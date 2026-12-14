const pad2 = (value) => String(value).padStart(2, '0')

export const todayLocalISO = (date = new Date()) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`

export const tomorrowLocalISO = (date = new Date()) => {
  const tomorrow = new Date(date)
  tomorrow.setDate(tomorrow.getDate() + 1)
  return todayLocalISO(tomorrow)
}

export const formatDateOnly = (value) => {
  if (!value) return '—'
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-KE', { timeZone: 'UTC' })
}

export const isDateBeforeToday = (value) => {
  if (!value) return false
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`)
  const today = new Date(`${todayLocalISO()}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date < today
}
