import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { bandForScore } from "../utils/kjsea.js";
import { isPlatformAdmin, schoolIdOf } from "../utils/tenant.js";
import { getSchoolSubscriptionSummary } from "../utils/subscription.js";
import { getSchoolFeePeriods, resolveActiveFeePeriod } from "../utils/feePeriods.js";

const feeLedgerTerm = (term) => {
  if (!term) return null;
  const value = String(term).trim();
  const match = value.match(/(?:^|term\s*)([123])$/i);
  return match ? match[1] : value;
};

export const getDashboardStats = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const { term, year } = req.query;
    const ledgerTerm = feeLedgerTerm(term);
    const ledgerYear = year ? Number(year) : null;
    const assessmentWhere = { student: { schoolId } };
    if (term) assessmentWhere.term = term;
    if (ledgerYear) {
      assessmentWhere.createdAt = {
        gte: new Date(Date.UTC(ledgerYear, 0, 1)),
        lt: new Date(Date.UTC(ledgerYear + 1, 0, 1)),
      };
    }

    const [studentCount, teacherCount, classCount, assessments, attendances, feeInvoices] = await Promise.all([
      prisma.student.count({ where: { schoolId } }),
      prisma.teacher.count({ where: { schoolId } }),
      prisma.class.count({ where: { schoolId } }),
      prisma.assessment.findMany({ where: assessmentWhere, select: { score: true, term: true } }),
      prisma.attendance.findMany({
        where: { student: { schoolId }, ...(year ? { year: Number(year) } : {}) },
        select: { status: true },
      }),
      prisma.feeInvoice.findMany({
        where: {
          student: { schoolId },
          ...(ledgerTerm ? { term: ledgerTerm } : {}),
          ...(ledgerYear ? { year: ledgerYear } : {}),
        },
        select: { amountDue: true, amountPaid: true, status: true },
      }),
    ]);

    const gradeDist = { EE: 0, ME: 0, AE: 0, BE: 0 };
    assessments.forEach((a) => {
      const band = bandForScore(a.score);
      if (band && gradeDist[band] !== undefined) gradeDist[band] += 1;
    });

    const attDist = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 };
    attendances.forEach((a) => { if (attDist[a.status] !== undefined) attDist[a.status]++; });

    let termTrend = [];
    try {
      termTrend = await prisma.assessment.groupBy({
        by: ["term"],
        where: { student: { schoolId } },
        _count: true,
      });
    } catch (_) {
      termTrend = [];
    }

    // Attendance rate (present / total)
    const totalAtt = attendances.length;
    const attendanceRate = totalAtt > 0
      ? Math.round((attDist.PRESENT / totalAtt) * 100)
      : null;

    // Fee totals from the invoice ledger (single source of truth)
    const expected = feeInvoices.reduce((total, invoice) => total + Number(invoice.amountDue ?? 0), 0);
    const collected = feeInvoices.reduce((total, invoice) => total + Number(invoice.amountPaid ?? 0), 0);
    const outstanding = feeInvoices.reduce(
      (total, invoice) => total + Math.max(0, Number(invoice.amountDue ?? 0) - Number(invoice.amountPaid ?? 0)),
      0,
    );
    const collectionRate = expected > 0 ? Math.round((collected / expected) * 100) : null;
    const unpaidInvoices = feeInvoices.filter((invoice) => ["UNPAID", "PARTIAL"].includes(invoice.status)).length;
    const feeTotals = {
      expected,
      collected,
      pending: outstanding,
      outstanding,
      collectionRate,
      unpaidInvoices,
    };

    return success(res, {
      studentCount,
      teacherCount,
      classCount,
      gradeDist,
      attDist,
      attendanceRate,
      termTrend,
      feeTotals,
    }, "Analytics fetched");
  } catch (err) {
    return error(res, err.message, err.status || 500);
  }
};

const CBC_GRADES = [
  { grade: "EE", label: "Exceeding Expectations" },
  { grade: "ME", label: "Meeting Expectations" },
  { grade: "AE", label: "Approaching Expectations" },
  { grade: "BE", label: "Below Expectations" },
];

const TERM_OPTIONS = [
  { value: "1", label: "Term 1" },
  { value: "2", label: "Term 2" },
  { value: "3", label: "Term 3" },
];

const pad2 = (value) => String(value).padStart(2, "0");
const dateKey = (value) => {
  const date = new Date(value);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
};

const termFromCalendarName = (name) => {
  const match = String(name ?? "").match(/term\s*([123])/i);
  return match ? match[1] : null;
};

const defaultTermForMonth = (monthIndex) => {
  if (monthIndex <= 3) return "1";
  if (monthIndex <= 7) return "2";
  return "3";
};

export const getAdminDashboardSummary = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const { term, year } = req.query;
    const requestedYear = year ? Number(year) : null;
    const requestedTerm = term ? String(term).trim() : null;
    const now = new Date();

    const [academicYears, feePeriods] = await Promise.all([
      prisma.academicYear.findMany({
        where: { schoolId },
        include: { terms: true },
        orderBy: { year: "desc" },
      }),
      getSchoolFeePeriods(schoolId),
    ]);
    const calendarTerms = academicYears.flatMap((academicYear) =>
      (academicYear.terms ?? []).map((calendarTerm) => ({
        ...calendarTerm,
        year: Number(academicYear.year),
      }))
    );
    const currentCalendarTerm = calendarTerms.find((calendarTerm) => {
      const start = new Date(calendarTerm.startDate);
      const end = new Date(calendarTerm.endDate);
      return start <= now && now <= end;
    });
    const currentYear = academicYears.find((academicYear) => academicYear.isCurrent)?.year ?? now.getFullYear();
    const academicYear = currentCalendarTerm?.year ?? currentYear;
    const academicTerm = currentCalendarTerm?.year === academicYear
      ? termFromCalendarName(currentCalendarTerm.name)
      : null;
    const academicPeriod = {
      term: academicTerm ?? (academicYear === currentYear ? defaultTermForMonth(now.getMonth()) : "1"),
      year: academicYear,
    };
    const activeFeePeriod = resolveActiveFeePeriod(feePeriods, academicPeriod);

    let selectedYear;
    let selectedTerm;
    if (requestedYear && requestedTerm) {
      selectedYear = requestedYear;
      selectedTerm = requestedTerm;
    } else if (requestedYear) {
      selectedYear = requestedYear;
      const yearFeePeriods = feePeriods.filter((period) => Number(period.year) === selectedYear);
      const calendarTerm = currentCalendarTerm?.year === selectedYear
        ? termFromCalendarName(currentCalendarTerm.name)
        : null;
      const fallbackTerm = calendarTerm
        ?? (selectedYear === currentYear ? defaultTermForMonth(now.getMonth()) : "1");
      selectedTerm = resolveActiveFeePeriod(yearFeePeriods, { term: fallbackTerm, year: selectedYear }).term;
    } else if (requestedTerm) {
      selectedTerm = requestedTerm;
      selectedYear = activeFeePeriod?.year ?? academicPeriod.year;
    } else {
      selectedYear = activeFeePeriod?.year ?? academicPeriod.year;
      selectedTerm = activeFeePeriod?.term ?? academicPeriod.term;
    }

    const yearOptions = [...new Set([
      selectedYear,
      currentYear,
      ...academicYears.map((academicYear) => Number(academicYear.year)).filter((value) => Number.isSafeInteger(value)),
      ...feePeriods.map((period) => Number(period.year)).filter((value) => Number.isSafeInteger(value)),
    ])].sort((a, b) => b - a);

    const yearStart = new Date(Date.UTC(selectedYear, 0, 1));
    const nextYearStart = new Date(Date.UTC(selectedYear + 1, 0, 1));

    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const trendStart = new Date(startOfToday);
    trendStart.setDate(trendStart.getDate() - 6);
    const dayAfterToday = new Date(startOfToday);
    dayAfterToday.setDate(dayAfterToday.getDate() + 1);

    const [
      studentCount,
      teacherCount,
      classCount,
      feeInvoices,
      assessments,
      attendanceRecords,
      ungradedSubmissions,
      unreadMessages,
      unassignedStudents,
      subscriptionSummary,
    ] = await Promise.all([
      prisma.student.count({ where: { schoolId } }),
      prisma.teacher.count({ where: { schoolId } }),
      prisma.class.count({ where: { schoolId } }),
      prisma.feeInvoice.findMany({
        where: { student: { schoolId }, term: selectedTerm, year: selectedYear },
        select: { amountDue: true, amountPaid: true, status: true },
      }),
      prisma.assessment.findMany({
        where: {
          student: { schoolId },
          term: selectedTerm,
          createdAt: { gte: yearStart, lt: nextYearStart },
        },
        select: { score: true },
      }),
      prisma.attendance.findMany({
        where: { student: { schoolId }, date: { gte: trendStart, lt: dayAfterToday } },
        select: { date: true, status: true },
      }),
      prisma.studentAssignment.count({
        where: {
          submitted: true,
          grade: null,
          student: { schoolId },
          assignment: { term: selectedTerm, class: { schoolId } },
        },
      }),
      prisma.message.count({
        where: { recipientId: Number(req.user.id), isRead: false, recipient: { schoolId } },
      }),
      prisma.student.count({ where: { schoolId, classId: null } }),
      getSchoolSubscriptionSummary(schoolId),
    ]);

    const expectedFees = feeInvoices.reduce((total, invoice) => total + Number(invoice.amountDue ?? 0), 0);
    const collectedFees = feeInvoices.reduce((total, invoice) => total + Number(invoice.amountPaid ?? 0), 0);
    const outstandingFees = feeInvoices.reduce(
      (total, invoice) => total + Math.max(0, Number(invoice.amountDue ?? 0) - Number(invoice.amountPaid ?? 0)),
      0,
    );
    const collectionRate = expectedFees > 0 ? Math.round((collectedFees / expectedFees) * 100) : null;
    const unpaidInvoices = feeInvoices.filter((invoice) => ["UNPAID", "PARTIAL"].includes(invoice.status)).length;

    const scoreCounts = { EE: 0, ME: 0, AE: 0, BE: 0 };
    for (const assessment of assessments) {
      const band = bandForScore(assessment.score);
      if (band && scoreCounts[band] !== undefined) scoreCounts[band] += 1;
    }
    const totalAssessments = assessments.length;
    const distribution = CBC_GRADES.map(({ grade, label }) => {
      const count = scoreCounts[grade];
      return {
        grade,
        label,
        count,
        percentage: totalAssessments > 0 ? Math.round((count / totalAssessments) * 100) : 0,
      };
    });

    const attendanceTrend = [];
    const trendByDate = new Map();
    for (let index = 0; index < 7; index += 1) {
      const day = new Date(trendStart);
      day.setDate(trendStart.getDate() + index);
      const entry = {
        date: dateKey(day),
        label: day.toLocaleDateString("en-KE", { weekday: "short" }),
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
        total: 0,
      };
      attendanceTrend.push(entry);
      trendByDate.set(entry.date, entry);
    }
    for (const record of attendanceRecords) {
      const entry = trendByDate.get(dateKey(record.date));
      if (!entry) continue;
      if (record.status === "PRESENT") entry.present += 1;
      else if (record.status === "ABSENT") entry.absent += 1;
      else if (record.status === "LATE") entry.late += 1;
      else if (record.status === "EXCUSED") entry.excused += 1;
      entry.total += 1;
    }
    const todayEntry = trendByDate.get(dateKey(startOfToday));
    const attendanceToday = {
      total: todayEntry.total,
      present: todayEntry.present,
      absent: todayEntry.absent,
      late: todayEntry.late,
      excused: todayEntry.excused,
      rate: todayEntry.total > 0 ? Math.round((todayEntry.present / todayEntry.total) * 100) : null,
      recorded: todayEntry.total > 0,
    };

    const cap = subscriptionSummary.studentCap;
    const capacity = {
      cap,
      capLabel: subscriptionSummary.studentCapLabel,
      remaining: cap == null ? null : Math.max(0, cap - studentCount),
      usagePercent: cap == null || cap <= 0 ? null : Math.round((studentCount / cap) * 100),
      reached: cap != null ? studentCount >= cap : false,
    };

    const termLabel = TERM_OPTIONS.find((option) => option.value === selectedTerm)?.label ?? selectedTerm;

    return success(res, {
      filters: {
        term: selectedTerm,
        year: selectedYear,
        termLabel,
        termOptions: TERM_OPTIONS,
        yearOptions,
      },
      counts: { students: studentCount, teachers: teacherCount, classes: classCount },
      capacity,
      attendanceToday,
      attendanceTrend,
      fees: {
        term: selectedTerm,
        year: selectedYear,
        currency: "KES",
        expected: expectedFees,
        collected: collectedFees,
        outstanding: outstandingFees,
        collectionRate,
        unpaidInvoices,
      },
      cbc: {
        term: selectedTerm,
        year: selectedYear,
        total: totalAssessments,
        distribution,
      },
      subscription: {
        planCode: subscriptionSummary.planCode,
        planName: subscriptionSummary.plan?.name ?? subscriptionSummary.planCode,
        status: subscriptionSummary.status,
        isLocked: subscriptionSummary.isLocked,
        isReadOnly: subscriptionSummary.isReadOnly,
        daysRemaining: subscriptionSummary.daysRemaining,
        graceDaysRemaining: subscriptionSummary.graceDaysRemaining,
        periodEnd: subscriptionSummary.periodEnd,
        activeUntil: subscriptionSummary.activeUntil,
        studentCap: cap,
        studentCapLabel: subscriptionSummary.studentCapLabel,
      },
      pendingActions: [
        { key: "unpaidInvoices", label: "Unpaid invoices", count: unpaidInvoices, path: "/fees", severity: "danger" },
        { key: "ungradedSubmissions", label: "Ungraded submissions", count: ungradedSubmissions, path: "/assignments", severity: "warning" },
        { key: "unreadMessages", label: "Unread messages", count: unreadMessages, path: "/messages", severity: "info" },
        { key: "absentToday", label: "Absent today", count: attendanceToday.absent, path: "/attendance", severity: "warning" },
        { key: "unassignedStudents", label: "Learners without a class", count: unassignedStudents, path: "/students", severity: "info" },
      ],
      generatedAt: now.toISOString(),
    }, "Dashboard summary fetched");
  } catch (err) {
    return error(res, err.message, err.status || 500);
  }
};

export const getFeePeriods = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const data = await getSchoolFeePeriods(schoolId);
    return success(res, data, "Fee periods fetched");
  } catch (err) {
    return error(res, err.message, err.status || 500);
  }
};

export const getClassPerformance = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const { classId, term } = req.query;
    if (!classId) return error(res, "classId required", 400);

    const cls = await prisma.class.findFirst({ where: { id: Number(classId), schoolId } });
    if (!cls) return error(res, "Class not found", 404);

    const students = await prisma.student.findMany({
      where: { classId: Number(classId), schoolId },
      include: {
        assessments: term ? { where: { term } } : true,
      },
    });

    const data = students.map((s) => {
      const scores = s.assessments.map((a) => a.score);
      const counts = { EE: 0, ME: 0, AE: 0, BE: 0 };
      scores.forEach((sc) => {
        const band = bandForScore(sc);
        if (band && counts[band] !== undefined) counts[band] += 1;
      });
      return { studentId: s.id, fullName: s.fullName, admissionNo: s.admissionNo, counts, total: scores.length };
    });

    return success(res, data, "Class performance fetched");
  } catch (err) {
    return error(res, err.message, err.status || 500);
  }
};

export const getAuditLogs = async (req, res) => {
  try {
    const where = isPlatformAdmin(req) ? {} : { user: { schoolId: schoolIdOf(req) } };
    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { user: { select: { fullName: true, email: true } } },
    });
    return success(res, logs, "Audit logs fetched");
  } catch (err) {
    return error(res, err.message, err.status || 500);
  }
};
