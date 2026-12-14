import { resolveDefaultAcademicPeriod } from './academicPeriod'

const isValidPeriod = (period) => (
  Number.isFinite(Number(period?.year)) && /^[123]$/.test(String(period?.term ?? '').trim())
)

export const resolveActiveFeePeriod = (feePeriods = [], academicYears = []) => {
  const defaults = resolveDefaultAcademicPeriod(academicYears)
  const valid = (feePeriods ?? []).filter(isValidPeriod)
  if (!valid.length) return defaults

  const periods = valid.map((period) => ({
    term: String(period.term),
    year: Number(period.year),
    collected: Number(period.collected ?? 0),
  }))

  const withCollected = periods.filter((period) => period.collected > 0)
  if (withCollected.length > 0) {
    const latestPaidYear = Math.max(...withCollected.map((period) => period.year))
    const chosen = withCollected
      .filter((period) => period.year === latestPaidYear)
      .sort((a, b) => Number(b.term) - Number(a.term))[0]
    return { term: chosen.term, year: String(chosen.year) }
  }

  const latestYear = Math.max(...periods.map((period) => period.year))
  const chosen = periods
    .filter((period) => period.year === latestYear)
    .sort((a, b) => Number(a.term) - Number(b.term))[0]
  return { term: chosen.term, year: String(chosen.year) }
}
