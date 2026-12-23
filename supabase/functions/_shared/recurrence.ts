/**
 * Chore recurrence: a small, tested subset of iCalendar RRULE, worked out on plain
 * calendar dates ('YYYY-MM-DD' in the household timezone), so clock changes can't
 * shift a chore onto the wrong day.
 *
 * Supported: 'ONCE', FREQ=DAILY[;INTERVAL=n], FREQ=WEEKLY;BYDAY=MO,TU,..[;INTERVAL=n],
 * FREQ=MONTHLY[;INTERVAL=n] (same day of the month as the start; months without that
 * day are skipped, as in RFC 5545; or ;BYMONTHDAY=-1 for the last day of each month) and FREQ=YEARLY[;INTERVAL=n] (29 Feb: leap years only).
 * Any of these can end with ;UNTIL=YYYYMMDD (inclusive, a household-local date).
 */

export const WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const
export type Weekday = (typeof WEEKDAYS)[number]

const WEEKDAY_SHORT: Record<Weekday, string> = { MO: 'Mon', TU: 'Tue', WE: 'Wed', TH: 'Thu', FR: 'Fri', SA: 'Sat', SU: 'Sun' }

export type Repeat =
  | { kind: 'once' }
  | { kind: 'daily'; interval: number; until?: string }
  | { kind: 'weekly'; interval: number; days: Weekday[]; until?: string }
  | { kind: 'monthly'; interval: number; until?: string; /** On the last day of each month (BYMONTHDAY=-1) rather than the start date's day. */ lastDay?: boolean }
  | { kind: 'yearly'; interval: number; until?: string }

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
  const until = untilDate(parts.UNTIL)
  const end = until ? { until } : {}
  if (parts.FREQ === 'WEEKLY') {
    const days = (parts.BYDAY ?? '')
      .split(',')
      .filter((d: string): d is Weekday => (WEEKDAYS as readonly string[]).includes(d))
    return { kind: 'weekly', interval, days: WEEKDAYS.filter((d) => days.includes(d)), ...end }
  }
  if (parts.FREQ === 'MONTHLY') return { kind: 'monthly', interval, ...(parts.BYMONTHDAY === '-1' ? { lastDay: true } : {}), ...end }
  if (parts.FREQ === 'YEARLY') return { kind: 'yearly', interval, ...end }
  return { kind: 'daily', interval, ...end }
}

/** UNTIL=20270301 or 20270301T235959Z → '2027-03-01'. */
function untilDate(v: string | undefined): string | undefined {
  const m = v?.match(/^(\d{4})(\d{2})(\d{2})/)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : undefined
}

export function toRRule(repeat: Repeat): string {
  if (repeat.kind === 'once') return 'ONCE'
  const interval = repeat.interval > 1 ? `;INTERVAL=${repeat.interval}` : ''
  const until = repeat.until ? `;UNTIL=${repeat.until.replace(/-/g, '')}` : ''
  if (repeat.kind === 'daily') return `FREQ=DAILY${interval}${until}`
  if (repeat.kind === 'monthly') return `FREQ=MONTHLY${interval}${repeat.lastDay ? ';BYMONTHDAY=-1' : ''}${until}`
  if (repeat.kind === 'yearly') return `FREQ=YEARLY${interval}${until}`
  return `FREQ=WEEKLY;BYDAY=${WEEKDAYS.filter((d) => repeat.days.includes(d)).join(',')}${interval}${until}`
}

/**
 * Turns an RRULE from elsewhere (e.g. Google Calendar) into one this module handles exactly,
 * or null if it can't be shown faithfully. COUNT becomes UNTIL; WKST is dropped; BYMONTHDAY /
 * BYMONTH are accepted when they just restate the start date. `start` is the first date.
 */
export function normaliseRRule(rrule: string, start: string): string | null {
  const parts = new Map<string, string>()
  for (const p of rrule.replace(/^RRULE:/i, '').split(';').filter(Boolean)) {
    const [k, v = ''] = p.split('=')
    parts.set(k.trim().toUpperCase(), v.trim().toUpperCase())
  }
  const freq = parts.get('FREQ')
  if (!freq || !['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq)) return null
  const [, sm, sd] = start.split('-').map(Number)
  for (const [k, v] of parts) {
    if (['FREQ', 'INTERVAL', 'UNTIL', 'COUNT', 'WKST'].includes(k)) continue
    if (k === 'BYDAY' && freq === 'WEEKLY' && v.split(',').every((d) => (WEEKDAYS as readonly string[]).includes(d))) continue
    if (k === 'BYMONTHDAY' && (freq === 'MONTHLY' || freq === 'YEARLY') && Number(v) === sd) continue
    if (k === 'BYMONTHDAY' && freq === 'MONTHLY' && v === '-1') continue
    if (k === 'BYMONTH' && freq === 'YEARLY' && Number(v) === sm) continue
    return null
  }
  if (parts.has('UNTIL') && !untilDate(parts.get('UNTIL'))) return null
  const base = new Map(parts)
  base.delete('COUNT')
  base.delete('WKST')
  if (base.get('BYMONTHDAY') !== '-1') base.delete('BYMONTHDAY')
  base.delete('BYMONTH')
  if (freq === 'WEEKLY' && !base.has('BYDAY')) base.set('BYDAY', WEEKDAYS[weekdayIndex(start)])
  let repeat = parseRRule([...base].map(([k, v]) => `${k}=${v}`).join(';'))
  if (repeat.kind === 'once') return null
  const count = parts.get('COUNT')
  if (count) {
    const n = Number.parseInt(count, 10)
    if (!(n >= 1 && n <= 5000)) return null
    // Walk forward to the nth occurrence and end there.
    const probe = toRRule({ ...repeat, until: undefined })
    let seen = 0
    let day = start
    for (let i = 0; i < 366 * 60 && seen < n; i++, day = addDays(day, 1)) if (occursOn(probe, start, day)) seen++
    if (seen < n) return null
    repeat = { ...repeat, until: addDays(day, -1) }
  }
  return toRRule(repeat)
}

/** Does a chore that starts on `start` fall on `date`? */
export function occursOn(rrule: string, start: string, date: string): boolean {
  const offset = dayNumber(date) - dayNumber(start)
  if (offset < 0) return false
  const repeat = parseRRule(rrule)
  if (repeat.kind === 'once') return offset === 0
  if (repeat.until && dayNumber(date) > dayNumber(repeat.until)) return false
  if (repeat.kind === 'daily') return offset % repeat.interval === 0
  if (repeat.kind === 'monthly' || repeat.kind === 'yearly') {
    const [sy, sm, sd] = start.split('-').map(Number)
    const [y, m, d] = date.split('-').map(Number)
    if (repeat.kind === 'monthly' && repeat.lastDay) {
      if (d !== new Date(Date.UTC(y, m, 0)).getUTCDate()) return false
    } else if (d !== sd) return false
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
  const text = describeBase(repeat, start)
  if (repeat.kind === 'once' || !repeat.until) return text
  const [y, m, d] = repeat.until.split('-').map(Number)
  const label = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)))
  return `${text}, until ${label}`
}

function describeBase(repeat: Repeat, start: string): string {
  if (repeat.kind === 'once') {
    const [y, m, d] = start.split('-').map(Number)
    const label = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)))
    return `Once on ${label}`
  }
  if (repeat.kind === 'daily') return repeat.interval === 1 ? 'Every day' : `Every ${repeat.interval} days`
  if (repeat.kind === 'monthly' || repeat.kind === 'yearly') {
    const [y, m, d] = start.split('-').map(Number)
    if (repeat.kind === 'monthly') {
      if (repeat.lastDay) return `${repeat.interval === 1 ? 'Every month' : `Every ${repeat.interval} months`} on the last day`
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
