/**
 * Chore recurrence: a small, tested subset of iCalendar RRULE, worked out on plain
 * calendar dates ('YYYY-MM-DD' in the household timezone), so clock changes can't
 * shift a chore onto the wrong day.
 *
 * Supported: 'ONCE', FREQ=DAILY[;INTERVAL=n], FREQ=WEEKLY;BYDAY=MO,TU,..[;INTERVAL=n],
 * FREQ=MONTHLY[;INTERVAL=n] (same day of the month as the start; months without that
 * day are skipped, as in RFC 5545) and FREQ=YEARLY[;INTERVAL=n] (29 Feb: leap years only).
 */

export const WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const
export type Weekday = (typeof WEEKDAYS)[number]

const WEEKDAY_SHORT: Record<Weekday, string> = { MO: 'Mon', TU: 'Tue', WE: 'Wed', TH: 'Thu', FR: 'Fri', SA: 'Sat', SU: 'Sun' }

export type Repeat =
  | { kind: 'once' }
  | { kind: 'daily'; interval: number }
  | { kind: 'weekly'; interval: number; days: Weekday[] }
  | { kind: 'monthly'; interval: number }
  | { kind: 'yearly'; interval: number }

/** Days since 1970-01-01 for a 'YYYY-MM-DD' date (no timezone involved). */
export function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}

/** Monday = 0 … Sunday = 6. */
export function weekdayIndex(date: string): number {
  // 1970-01-01 was a Thursday (index 3).
  return (((dayNumber(date) + 3) % 7) + 7) % 7
}

export function addDays(date: string, days: number): string {
  return new Date((dayNumber(date) + days) * 86_400_000).toISOString().slice(0, 10)
}

export function parseRRule(rrule: string): Repeat {
  if (rrule.trim().toUpperCase() === 'ONCE') return { kind: 'once' }
  const parts = Object.fromEntries(
    rrule
      .replace(/^RRULE:/i, '')
      .split(';')
      .filter(Boolean)
      .map((p) => {
        const [k, v = ''] = p.split('=')
        return [k.trim().toUpperCase(), v.trim().toUpperCase()]
      }),
  )
  const interval = Math.max(1, Number.parseInt(parts.INTERVAL ?? '1', 10) || 1)
  if (parts.FREQ === 'WEEKLY') {
    const days = (parts.BYDAY ?? '')
      .split(',')
      .filter((d: string): d is Weekday => (WEEKDAYS as readonly string[]).includes(d))
    return { kind: 'weekly', interval, days: WEEKDAYS.filter((d) => days.includes(d)) }
  }
  if (parts.FREQ === 'MONTHLY') return { kind: 'monthly', interval }
  if (parts.FREQ === 'YEARLY') return { kind: 'yearly', interval }
  return { kind: 'daily', interval }
}

export function toRRule(repeat: Repeat): string {
  if (repeat.kind === 'once') return 'ONCE'
  const interval = repeat.interval > 1 ? `;INTERVAL=${repeat.interval}` : ''
  if (repeat.kind === 'daily') return `FREQ=DAILY${interval}`
  if (repeat.kind === 'monthly') return `FREQ=MONTHLY${interval}`
  if (repeat.kind === 'yearly') return `FREQ=YEARLY${interval}`
  return `FREQ=WEEKLY;BYDAY=${WEEKDAYS.filter((d) => repeat.days.includes(d)).join(',')}${interval}`
}

/** Does a chore that starts on `start` fall on `date`? */
export function occursOn(rrule: string, start: string, date: string): boolean {
  const offset = dayNumber(date) - dayNumber(start)
  if (offset < 0) return false
  const repeat = parseRRule(rrule)
  if (repeat.kind === 'once') return offset === 0
  if (repeat.kind === 'daily') return offset % repeat.interval === 0
  if (repeat.kind === 'monthly' || repeat.kind === 'yearly') {
    const [sy, sm, sd] = start.split('-').map(Number)
    const [y, m, d] = date.split('-').map(Number)
    if (d !== sd) return false
    if (repeat.kind === 'monthly') return ((y - sy) * 12 + (m - sm)) % repeat.interval === 0
    return m === sm && (y - sy) % repeat.interval === 0
  }
  if (!repeat.days.includes(WEEKDAYS[weekdayIndex(date)])) return false
  // Count whole weeks from the Monday of the start week, so "every 2 weeks" stays aligned.
  const startMonday = dayNumber(start) - weekdayIndex(start)
  const weeks = Math.floor((dayNumber(date) - startMonday) / 7)
  return weeks % repeat.interval === 0
}

function joinWithAnd(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}

/** Plain-English summary, e.g. "Every day", "Mon, Wed and Fri", "Once on 20 December". */
export function describeRepeat(rrule: string, start: string): string {
  const repeat = parseRRule(rrule)
  if (repeat.kind === 'once') {
    const [y, m, d] = start.split('-').map(Number)
    const label = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)))
    return `Once on ${label}`
  }
  if (repeat.kind === 'daily') return repeat.interval === 1 ? 'Every day' : `Every ${repeat.interval} days`
  if (repeat.kind === 'monthly' || repeat.kind === 'yearly') {
    const [y, m, d] = start.split('-').map(Number)
    if (repeat.kind === 'monthly') {
      const suffix = d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'
      return `${repeat.interval === 1 ? 'Every month' : `Every ${repeat.interval} months`} on the ${d}${suffix}`
    }
    const label = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)))
    return `${repeat.interval === 1 ? 'Every year' : `Every ${repeat.interval} years`} on ${label}`
  }
  if (repeat.days.length === 7) return repeat.interval === 1 ? 'Every day' : `Every ${repeat.interval} weeks, every day`
  const isWeekdays = repeat.days.length === 5 && !repeat.days.includes('SA') && !repeat.days.includes('SU')
  const days = isWeekdays ? 'weekdays' : joinWithAnd(repeat.days.map((d) => WEEKDAY_SHORT[d]))
  if (repeat.interval === 1) return isWeekdays ? 'Weekdays' : days
  return `Every ${repeat.interval} weeks on ${days}`
}
