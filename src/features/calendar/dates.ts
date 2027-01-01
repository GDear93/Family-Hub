import { addDays, weekdayIndex } from '../../lib/recurrence'
import { formatter } from '../../lib/zoned'

/** Monday of the week containing `date`. */
export function startOfWeek(date: string): string {
  return addDays(date, -weekdayIndex(date))
}

export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`
}

export function addMonths(date: string, n: number): string {
  const [y, m] = date.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`
}

/** Formats a 'YYYY-MM-DD' date (no timezone shifts). */
export function fmt(date: string, options: Intl.DateTimeFormatOptions): string {
  const [y, m, d] = date.split('-').map(Number)
  return formatter('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)))
}

/** The 6×7 grid of dates shown for the month containing `date` (Monday first). */
export function monthGrid(date: string): string[] {
  const first = startOfWeek(startOfMonth(date))
  return Array.from({ length: 42 }, (_, i) => addDays(first, i))
}
