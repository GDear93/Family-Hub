/** Day of the month: 1–28 (every month has them) or 'last'. */
export type MonthDay = number | 'last'

export const ordinal = (d: number) => `${d}${d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'}`
const lastOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

/** The first date on or after `today` that falls on `day` of the month. */
export function nextMonthDay(today: string, day: MonthDay): string {
  const [y, m, d] = today.split('-').map(Number)
  const target = (yy: number, mm: number) => (day === 'last' ? lastOfMonth(yy, mm) : day)
  let [yy, mm] = [y, m]
  if (target(yy, mm) < d) [yy, mm] = mm === 12 ? [yy + 1, 1] : [yy, mm + 1]
  return `${yy}-${String(mm).padStart(2, '0')}-${String(target(yy, mm)).padStart(2, '0')}`
}

