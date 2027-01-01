// Shared by the app and the notify Edge Function, so reminders use exactly the calendar's rules.
import { addDays, dayNumber, occursOn } from './recurrence.ts'
import { dateIn, HOUSEHOLD_TZ, timeIn, zonedToUtc } from './zoned.ts'

/** The event fields expansion needs. */
export interface EventLike {
  id: string
  title: string
  all_day: boolean
  starts_at: string
  ends_at: string
  rrule: string | null
  exdates: string[]
}

export interface Occurrence<E extends EventLike = EventLike> {
  /** Unique per occurrence: event id + local start date. */
  key: string
  event: E
  /** Local start date of this occurrence ('YYYY-MM-DD'). */
  date: string
  start: Date
  end: Date
  allDay: boolean
}

/** Local date of an all-day event's last day (its stored end is exclusive midnight). */
function allDaySpan(event: EventLike, tz: string): number {
  const startDate = dateIn(new Date(event.starts_at), tz)
  const endDate = dateIn(new Date(event.ends_at), tz)
  return Math.max(1, dayNumber(endDate) - dayNumber(startDate))
}

/**
 * Every occurrence that overlaps the local dates `from`..`to` (inclusive).
 * Repeating timed events keep their local clock time (09:00 stays 09:00 after the clocks change).
 */
export function expandEvents<E extends EventLike>(events: E[], from: string, to: string, tz = HOUSEHOLD_TZ): Occurrence<E>[] {
  const rangeStart = zonedToUtc(from, '00:00', tz).getTime()
  const rangeEnd = zonedToUtc(addDays(to, 1), '00:00', tz).getTime()
  const out: Occurrence<E>[] = []
  // Two days either side is more than any timezone or clock change can shift an event.
  const margin = 2 * 86_400_000

  for (const event of events) {
    const start = new Date(event.starts_at)
    const end = new Date(event.ends_at)
    // Most events are nowhere near the range: skip them before the slower timezone work.
    if (start.getTime() >= rangeEnd + margin || (!event.rrule && end.getTime() <= rangeStart - margin && start.getTime() <= rangeStart - margin)) continue
    const startDate = dateIn(start, tz)
    const startTime = timeIn(start, tz)
    const duration = end.getTime() - start.getTime()
    const span = event.all_day ? allDaySpan(event, tz) : Math.ceil(duration / 86_400_000) + 1

    const make = (date: string): Occurrence<E> => {
      const s = event.all_day ? zonedToUtc(date, '00:00', tz) : zonedToUtc(date, startTime, tz)
      const e = event.all_day ? zonedToUtc(addDays(date, span), '00:00', tz) : new Date(s.getTime() + duration)
      return { key: `${event.id}:${date}`, event, date, start: s, end: e, allDay: event.all_day }
    }
    const overlaps = (o: Occurrence<E>) => o.start.getTime() < rangeEnd && (o.end.getTime() > rangeStart || (o.end.getTime() === o.start.getTime() && o.start.getTime() >= rangeStart))

    if (!event.rrule) {
      const o = make(startDate)
      if (overlaps(o)) out.push(o)
      continue
    }

    // Look back far enough to catch occurrences that started earlier but run into the range.
    let d = dayNumber(addDays(from, -span)) > dayNumber(startDate) ? addDays(from, -span) : startDate
    for (; dayNumber(d) <= dayNumber(to); d = addDays(d, 1)) {
      if (!occursOn(event.rrule, startDate, d) || event.exdates.includes(d)) continue
      const o = make(d)
      if (overlaps(o)) out.push(o)
    }
  }

  return out.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime() || a.event.title.localeCompare(b.event.title))
}

/** Occurrences that touch local `date` (all-day first, then by time). */
export function onDay<O extends Occurrence>(occurrences: O[], date: string, tz = HOUSEHOLD_TZ): O[] {
  const s = zonedToUtc(date, '00:00', tz).getTime()
  const e = zonedToUtc(addDays(date, 1), '00:00', tz).getTime()
  return occurrences.filter((o) => o.start.getTime() < e && (o.end.getTime() > s || (o.end.getTime() === o.start.getTime() && o.start.getTime() >= s)))
}

/** "09:00–10:30", or "All day". Multi-day timed events show "from 18:00" / "until 10:00" on later days. */
export function timeLabel(o: Occurrence, day: string, tz = HOUSEHOLD_TZ): string {
  if (o.allDay) return 'All day'
  const startsToday = dateIn(o.start, tz) === day
  const endsToday = dateIn(new Date(o.end.getTime() - 1), tz) === day || o.end.getTime() === o.start.getTime()
  const s = timeIn(o.start, tz)
  const e = timeIn(o.end, tz)
  if (startsToday && endsToday) return o.end.getTime() === o.start.getTime() ? s : `${s}–${e}`
  if (startsToday) return `from ${s}`
  if (endsToday) return `until ${e}`
  return 'All day'
}
