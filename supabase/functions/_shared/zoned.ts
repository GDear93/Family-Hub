/** Default household timezone. */
export const HOUSEHOLD_TZ = 'Europe/London'

const formatters = new Map<string, Intl.DateTimeFormat>()

/**
 * A shared date formatter. Creating one is very slow (especially on older iPads) while using one
 * is quick, so each distinct format is made once and kept.
 */
export function formatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = locale + JSON.stringify(options)
  let f = formatters.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat(locale, options)
    formatters.set(key, f)
  }
  return f
}

/**
 * Converting between UTC instants and wall-clock time in the household timezone,
 * without a date library. Correct across clock changes.
 */

/** How far `tz` is ahead of UTC at `instant`, in milliseconds (BST = +3 600 000). */
export function zoneOffsetMs(instant: Date, tz = HOUSEHOLD_TZ): number {
  const parts = Object.fromEntries(
    formatter('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(instant)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, Number(p.value)]),
  )
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000
}

/**
 * The instant at wall-clock `time` ('HH:MM') on `date` ('YYYY-MM-DD') in `tz`.
 * A time skipped by the spring clock change (e.g. 01:30) comes out an hour later.
 */
export function zonedToUtc(date: string, time = '00:00', tz = HOUSEHOLD_TZ): Date {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, d, hh, mm)
  const first = guess - zoneOffsetMs(new Date(guess), tz)
  const second = guess - zoneOffsetMs(new Date(first), tz)
  return new Date(second)
}

/** 'YYYY-MM-DD' of `instant` in `tz`. */
export function dateIn(instant: Date, tz = HOUSEHOLD_TZ): string {
  return formatter('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant)
}

/** 'HH:MM' (24-hour) of `instant` in `tz`. */
export function timeIn(instant: Date, tz = HOUSEHOLD_TZ): string {
  return formatter('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(instant)
}
