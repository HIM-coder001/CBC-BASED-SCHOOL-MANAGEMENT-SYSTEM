import prisma from "../../prisma/client.js";
import { PLANS, DEFAULT_PLAN, GRACE_DAYS, TRIAL_DAYS, TRIAL_PLAN } from "../config/plans.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const addDays = (date, days) => new Date(date.getTime() + days * DAY_MS);
const asDate = (value) => (value ? new Date(value) : null);
const maxDate = (...dates) => dates.filter(Boolean).reduce((latest, date) => (date > latest ? date : latest), new Date(0));

export const getPlan = (code) => PLANS[code] ?? PLANS[DEFAULT_PLAN];

export const buildTrialSubscription = (now = new Date(), plan = TRIAL_PLAN) => ({
  plan: PLANS[plan] ? plan : TRIAL_PLAN,
  trialEndsAt: addDays(now, TRIAL_DAYS),
  periodStart: null,
  periodEnd: null,
  graceDays: GRACE_DAYS,
});

export const toEffectiveSubscription = (subscription, now = new Date()) => {
  const graceDays = Number.isInteger(subscription?.graceDays) ? subscription.graceDays : GRACE_DAYS;
  const plan = getPlan(subscription?.plan);
  const periodStart = asDate(subscription?.periodStart);
  const periodEnd = asDate(subscription?.periodEnd);
  const trialEndsAt = asDate(subscription?.trialEndsAt);

  const activeUntil = maxDate(periodEnd, trialEndsAt);
  const hasCoverage = activeUntil.getTime() > 0;
  let status = "LOCKED";
  if (hasCoverage) {
    if (periodEnd && now <= periodEnd) status = "ACTIVE";
    else if (trialEndsAt && now <= trialEndsAt) status = "TRIALING";
  }
  const graceEndsAt = hasCoverage ? addDays(activeUntil, graceDays) : null;
  if (status === "LOCKED" && graceEndsAt && now <= graceEndsAt) status = "GRACE";

  const daysRemaining = hasCoverage && activeUntil > now
    ? Math.max(0, Math.ceil((activeUntil.getTime() - now.getTime()) / DAY_MS))
    : 0;
  const graceDaysRemaining = status === "GRACE" && graceEndsAt
    ? Math.max(0, Math.ceil((graceEndsAt.getTime() - now.getTime()) / DAY_MS))
    : 0;

  return {
    schoolId: subscription?.schoolId ?? null,
    planCode: plan.code,
    plan,
    status,
    isReadOnly: status === "GRACE",
    isLocked: status === "LOCKED",
    trialEndsAt: trialEndsAt ? trialEndsAt.toISOString() : null,
    periodStart: periodStart ? periodStart.toISOString() : null,
    periodEnd: periodEnd ? periodEnd.toISOString() : null,
    activeUntil: hasCoverage ? activeUntil.toISOString() : null,
    graceDays,
    graceEndsAt: graceEndsAt ? graceEndsAt.toISOString() : null,
    daysRemaining,
    graceDaysRemaining,
    studentCap: plan.studentCap,
    studentCapLabel: plan.studentCapLabel,
    entitlements: plan.entitlements,
  };
};

export const getSchoolSubscriptionSummary = async (schoolId, now = new Date()) => {
  const record = await prisma.schoolSubscription.findUnique({ where: { schoolId } });
  if (!record) {
    return toEffectiveSubscription({ schoolId, plan: "MSINGI", periodStart: null, periodEnd: null, trialEndsAt: null, graceDays: GRACE_DAYS }, now);
  }
  return toEffectiveSubscription(record, now);
};

export const getStudentCapacity = async (schoolId) => {
  const summary = await getSchoolSubscriptionSummary(schoolId);
  const cap = summary.studentCap;
  if (cap == null) {
    return { summary, cap: null, count: null, remaining: null, reached: false, message: null };
  }
  const count = await prisma.student.count({ where: { schoolId } });
  const remaining = Math.max(0, cap - count);
  const reached = count >= cap;
  return {
    summary,
    cap,
    count,
    remaining,
    reached,
    message: reached
      ? `Your ${summary.plan.name} plan allows up to ${cap} learners. Upgrade your plan to add more students.`
      : null,
  };
};

export const activateSubscription = async (tx, { schoolId, plan, term, confirmedById = null, now = new Date() }) => {
  const termStart = asDate(term.startDate);
  const termEnd = asDate(term.endDate);
  if (!termEnd || termEnd <= now) {
    const err = new Error("The selected academic term has already ended.");
    err.status = 400;
    throw err;
  }

  const existing = await tx.schoolSubscription.findUnique({ where: { schoolId } });
  const existingPeriodEnd = asDate(existing?.periodEnd);
  const currentlyActive = existingPeriodEnd && existingPeriodEnd > now;
  const periodStart = currentlyActive ? (asDate(existing.periodStart) ?? now) : now;
  const periodEnd = currentlyActive && existingPeriodEnd > termEnd ? existingPeriodEnd : termEnd;

  const data = {
    plan,
    trialEndsAt: null,
    periodStart,
    periodEnd,
    graceDays: GRACE_DAYS,
  };

  const subscription = existing
    ? await tx.schoolSubscription.update({ where: { schoolId }, data })
    : await tx.schoolSubscription.create({ data: { schoolId, ...data } });

  return { subscription, periodStart, periodEnd };
};

export const isFeatureEnabled = (summary, feature) => {
  if (!feature) return true;
  return Array.isArray(summary?.entitlements) && summary.entitlements.includes(feature);
};

export const subscriptionDenial = (denial) => ({
  success: false,
  code: denial.code,
  message: denial.message,
  ...(denial.feature ? { feature: denial.feature } : {}),
});

export const completeSubscriptionPayment = async (paymentId, { receipt = null, amount = null } = {}) => {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.subscriptionPayment.findUnique({
      where: { id: paymentId },
      include: { term: true },
    });
    if (!payment) return null;
    if (payment.status === "COMPLETED") return payment;
    if (payment.status !== "PENDING") return payment;

    if (amount != null && Math.abs(Number(amount) - Number(payment.amount)) > 0.01) {
      return tx.subscriptionPayment.update({
        where: { id: payment.id },
        data: {
          status: "FAILED",
          notes: "Payment amount did not match the subscription invoice.",
        },
      });
    }

    if (!payment.term) {
      return tx.subscriptionPayment.update({
        where: { id: payment.id },
        data: { status: "FAILED", notes: "The selected academic term no longer exists." },
      });
    }

    const claimed = await tx.subscriptionPayment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: {
        status: "COMPLETED",
        ...(receipt ? { mpesaReceipt: receipt } : {}),
      },
    });
    if (claimed.count === 0) {
      return tx.subscriptionPayment.findUnique({ where: { id: payment.id }, include: { term: true } });
    }

    const { periodStart, periodEnd } = await activateSubscription(tx, {
      schoolId: payment.schoolId,
      plan: payment.plan,
      term: payment.term,
      confirmedById: payment.initiatedById,
    });

    return tx.subscriptionPayment.update({
      where: { id: payment.id },
      data: { periodStart, periodEnd },
      include: { term: true },
    });
  });
};

export const failSubscriptionPayment = async (paymentId, notes) => {
  return prisma.subscriptionPayment.updateMany({
    where: { id: paymentId, status: "PENDING" },
    data: { status: "FAILED", notes },
  });
};
