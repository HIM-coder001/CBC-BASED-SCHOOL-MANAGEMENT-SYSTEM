import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { schoolIdOf } from "../utils/tenant.js";
import { isMpesaConfigured, initiateSTKPush } from "../utils/mpesa.js";
import { PLANS, TRIAL_DAYS, publicPlans } from "../config/plans.js";
import {
  activateSubscription,
  getSchoolSubscriptionSummary,
} from "../utils/subscription.js";

const getTermLabel = (term) => `${term.name} ${term.academicYear?.year ?? ""}`.trim();

const validateBillableTerm = async (schoolId, termId) => {
  const term = await prisma.term.findUnique({
    where: { id: Number(termId) },
    include: { academicYear: { select: { schoolId: true, year: true } } },
  });
  if (!term || term.academicYear?.schoolId !== schoolId) {
    return { errorMessage: "Academic term not found", status: 404 };
  }
  if (new Date(term.endDate) <= new Date()) {
    return { errorMessage: "Select a current or upcoming academic term.", status: 400 };
  }
  return { term };
};

const assertTermNotAlreadyCovered = (summary, planCode, term) => {
  if (summary.status !== "ACTIVE" || !summary.periodEnd) return null;
  const termEnd = new Date(term.endDate);
  const covered = termEnd <= new Date(summary.periodEnd);
  if (!covered) return null;

  if (planCode === summary.planCode) {
    return "This term is already covered by your current subscription. Choose a later term to renew.";
  }
  if (PLANS[planCode].price < summary.plan.price) {
    return "Plan downgrades take effect when your current coverage ends. Choose a later term for a lower plan.";
  }
  return null;
};

export const getSubscription = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const [summary, school, studentCount] = await Promise.all([
      getSchoolSubscriptionSummary(schoolId),
      prisma.school.findUnique({ where: { id: schoolId }, select: { name: true } }),
      prisma.student.count({ where: { schoolId } }),
    ]);
    return success(res, {
      ...summary,
      schoolName: school?.name ?? "",
      studentCount,
      trialDays: TRIAL_DAYS,
      plans: publicPlans(),
      mpesaConfigured: isMpesaConfigured(),
    }, "Subscription fetched");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const getBillingTerms = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const now = new Date();
    const [summary, allTerms] = await Promise.all([
      getSchoolSubscriptionSummary(schoolId),
      prisma.term.findMany({
        where: { academicYear: { schoolId } },
        include: { academicYear: { select: { year: true } } },
        orderBy: [{ startDate: "asc" }, { id: "asc" }],
      }),
    ]);

    const coverageEnd = summary.status === "ACTIVE" && summary.periodEnd ? new Date(summary.periodEnd) : null;
    const terms = allTerms
      .filter((term) => new Date(term.endDate) > now)
      .map((term) => ({
        id: term.id,
        name: term.name,
        year: term.academicYear?.year ?? null,
        label: getTermLabel(term),
        startDate: term.startDate,
        endDate: term.endDate,
        covered: Boolean(coverageEnd && new Date(term.endDate) <= coverageEnd),
      }));

    return success(res, {
      terms,
      needsTerms: terms.length === 0,
      activeUntil: summary.activeUntil,
    }, "Billing terms fetched");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const getBillingPayments = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const payments = await prisma.subscriptionPayment.findMany({
      where: { schoolId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        plan: true,
        termName: true,
        amount: true,
        phone: true,
        status: true,
        method: true,
        mpesaReceipt: true,
        reference: true,
        notes: true,
        periodStart: true,
        periodEnd: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return success(res, payments, "Subscription payments fetched");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const initiateSubscriptionPayment = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const { planCode, termId, phone } = req.body;
    const plan = PLANS[planCode];
    if (!plan) return error(res, "Select a valid subscription plan", 400);

    const termCheck = await validateBillableTerm(schoolId, termId);
    if (termCheck.errorMessage) return error(res, termCheck.errorMessage, termCheck.status);
    const { term } = termCheck;

    const summary = await getSchoolSubscriptionSummary(schoolId);
    const coveredError = assertTermNotAlreadyCovered(summary, planCode, term);
    if (coveredError) return error(res, coveredError, 400);

    const payment = await prisma.subscriptionPayment.create({
      data: {
        schoolId,
        plan: planCode,
        termId: term.id,
        termName: getTermLabel(term),
        amount: plan.price,
        phone,
        status: "PENDING",
        method: "MPESA",
        initiatedById: req.user.id,
      },
    });

    let stkResponse;
    try {
      stkResponse = await initiateSTKPush({
        phone,
        amount: plan.price,
        accountRef: `EDU-${schoolId}`,
        description: `EDU LINK ${plan.name} subscription`,
      });
    } catch (stkErr) {
      await prisma.subscriptionPayment.update({
        where: { id: payment.id },
        data: { status: "FAILED", notes: "M-Pesa prompt could not be initiated." },
      });
      const isNetworkError = stkErr.code === "ENOTFOUND" || stkErr.code === "ECONNREFUSED" || stkErr.code === "ETIMEDOUT";
      if (stkErr.status === 503 || !isMpesaConfigured()) {
        return error(res, "M-Pesa online recharge is not configured yet. Contact EDU LINK support to pay via Paybill or bank transfer.", 503);
      }
      if (isNetworkError) {
        return error(res, "M-Pesa service is currently unreachable. Please try again shortly.", 503);
      }
      return error(res, "M-Pesa could not initiate the payment. Check the phone number and try again.", 502);
    }

    if (!stkResponse?.CheckoutRequestID) {
      await prisma.subscriptionPayment.update({
        where: { id: payment.id },
        data: { status: "FAILED", notes: "M-Pesa did not return a checkout request ID." },
      });
      return error(res, "M-Pesa could not initiate the payment. Please try again.", 502);
    }

    await prisma.subscriptionPayment.update({
      where: { id: payment.id },
      data: { checkoutRequestId: stkResponse.CheckoutRequestID },
    });

    return success(res, {
      paymentId: payment.id,
      checkoutRequestId: stkResponse.CheckoutRequestID,
      amount: plan.price,
      planCode,
      termName: getTermLabel(term),
      message: "Payment prompt sent to phone. Enter your M-Pesa PIN to complete.",
    }, "STK Push initiated");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const getSubscriptionPaymentStatus = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const payment = await prisma.subscriptionPayment.findUnique({
      where: { checkoutRequestId: req.params.checkoutRequestId },
      select: {
        id: true,
        schoolId: true,
        plan: true,
        termName: true,
        amount: true,
        status: true,
        notes: true,
        mpesaReceipt: true,
        periodStart: true,
        periodEnd: true,
      },
    });
    if (!payment || payment.schoolId !== schoolId) {
      return error(res, "Payment not found", 404);
    }
    const { schoolId: _schoolId, ...safePayment } = payment;
    return success(res, safePayment, "Payment status fetched");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const recordManualSubscriptionPayment = async (req, res) => {
  try {
    const { schoolId, planCode, termId, reference, method = "BANK", notes } = req.body;
    const plan = PLANS[planCode];
    if (!plan) return error(res, "Select a valid subscription plan", 400);

    const school = await prisma.school.findUnique({ where: { id: Number(schoolId) } });
    if (!school) return error(res, "School not found", 404);

    const termCheck = await validateBillableTerm(school.id, termId);
    if (termCheck.errorMessage) return error(res, termCheck.errorMessage, termCheck.status);
    const { term } = termCheck;

    const duplicate = await prisma.subscriptionPayment.findFirst({
      where: { schoolId: school.id, reference, status: "COMPLETED" },
      select: { id: true },
    });
    if (duplicate) return error(res, "A completed subscription payment with this reference already exists", 409);

    const summary = await getSchoolSubscriptionSummary(school.id);
    const coveredError = assertTermNotAlreadyCovered(summary, planCode, term);
    if (coveredError) return error(res, coveredError, 400);

    const result = await prisma.$transaction(async (tx) => {
      const activation = await activateSubscription(tx, {
        schoolId: school.id,
        plan: planCode,
        term,
        confirmedById: req.user.id,
      });
      const payment = await tx.subscriptionPayment.create({
        data: {
          schoolId: school.id,
          plan: planCode,
          termId: term.id,
          termName: getTermLabel(term),
          amount: plan.price,
          status: "COMPLETED",
          method,
          reference,
          notes,
          periodStart: activation.periodStart,
          periodEnd: activation.periodEnd,
          confirmedById: req.user.id,
        },
      });
      return { payment, subscription: activation.subscription };
    });

    return success(res, result, "Subscription payment recorded and school activated");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};
