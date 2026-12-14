import prisma from "../../prisma/client.js";

const mapPeriod = (period) => {
  const expected = Number(period._sum?.amountDue ?? 0);
  const collected = Number(period._sum?.amountPaid ?? 0);
  return {
    year: Number(period.year),
    term: String(period.term),
    count: typeof period._count === "number" ? period._count : Number(period._count?._all ?? 0),
    expected,
    collected,
    outstanding: Math.max(0, expected - collected),
  };
};

const sortPeriods = (periods) => periods.sort(
  (a, b) => b.year - a.year || Number(b.term) - Number(a.term)
);

export const getSchoolFeePeriods = async (schoolId) => {
  const periods = await prisma.feeInvoice.groupBy({
    by: ["year", "term"],
    where: { student: { schoolId } },
    _sum: { amountDue: true, amountPaid: true },
    _count: true,
  });
  return sortPeriods(periods.map(mapPeriod));
};

export const getStudentFeePeriods = async (studentId) => {
  const periods = await prisma.feeInvoice.groupBy({
    by: ["year", "term"],
    where: { studentId: Number(studentId) },
    _sum: { amountDue: true, amountPaid: true },
    _count: true,
  });
  return sortPeriods(periods.map(mapPeriod));
};

export const resolveActiveFeePeriod = (feePeriods = [], fallback = null) => {
  const normalizedFallback = fallback
    ? { term: String(fallback.term), year: Number(fallback.year) }
    : null;
  const valid = (feePeriods ?? []).filter((period) => (
    Number.isFinite(Number(period?.year)) && /^[123]$/.test(String(period?.term ?? "").trim())
  ));
  if (!valid.length) return normalizedFallback;

  const periods = valid.map((period) => ({
    term: String(period.term),
    year: Number(period.year),
    collected: Number(period.collected ?? 0),
  }));

  const withCollected = periods.filter((period) => period.collected > 0);
  if (withCollected.length > 0) {
    const latestPaidYear = Math.max(...withCollected.map((period) => period.year));
    const chosen = withCollected
      .filter((period) => period.year === latestPaidYear)
      .sort((a, b) => Number(b.term) - Number(a.term))[0];
    return { term: chosen.term, year: latestPaidYear };
  }

  const latestYear = Math.max(...periods.map((period) => period.year));
  const chosen = periods
    .filter((period) => period.year === latestYear)
    .sort((a, b) => Number(a.term) - Number(b.term))[0];
  return { term: chosen.term, year: latestYear };
};
