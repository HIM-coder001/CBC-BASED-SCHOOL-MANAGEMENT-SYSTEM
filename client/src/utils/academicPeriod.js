const termFromCalendarName = (name) => {
  const match = String(name ?? '').match(/term\s*([123])/i)
  return match ? match[1] : null
}

const defaultTermForMonth = (monthIndex) => {
  if (monthIndex <= 3) return '1'
  if (monthIndex <= 7) return '2'
  return '3'
}

export const resolveDefaultAcademicPeriod = (academicYears = [], now = new Date()) => {
  const calendarTerms = academicYears.flatMap((academicYear) =>
    (academicYear.terms ?? []).map((term) => ({
      ...term,
      year: Number(academicYear.year),
    }))
  )
  const currentCalendarTerm = calendarTerms.find((term) => {
    const start = new Date(term.startDate)
    const end = new Date(term.endDate)
    return start <= now && now <= end
  })
  const currentYear = academicYears.find((academicYear) => academicYear.isCurrent)?.year ?? now.getFullYear()
  const selectedYear = currentCalendarTerm?.year ?? currentYear
  const calendarTerm = currentCalendarTerm?.year === selectedYear
    ? termFromCalendarName(currentCalendarTerm.name)
    : null
  const selectedTerm = calendarTerm
    ?? (selectedYear === currentYear ? defaultTermForMonth(now.getMonth()) : '1')

  return { term: String(selectedTerm), year: String(selectedYear) }
}
