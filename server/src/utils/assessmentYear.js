export const normalizeAssessmentYear = (value, fallback = new Date().getFullYear()) => {
  if (value === undefined || value === null || value === "") return fallback;
  const year = Number(value);
  return Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : null;
};
