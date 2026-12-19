import { addDays, dayNumber } from '../../lib/recurrence'
import type { CalendarEvent } from '../../lib/types'
import { expandEvents } from './expand'

export interface Countdown {
  key: string
  title: string
  date: string
  days: number
}

/** Next occurrence of each countdown event (today onwards, within ~13 months), soonest first. */
export function upcomingCountdowns(events: CalendarEvent[], today: string, tz: string, limit = 4): Countdown[] {
  const occ = expandEvents(events.filter((e) => e.countdown), today, addDays(today, 400), tz)
  const seen = new Set<string>()
  const out: Countdown[] = []
  for (const o of occ.sort((a, b) => a.start.getTime() - b.start.getTime())) {
    if (seen.has(o.event.id) || dayNumber(o.date) < dayNumber(today)) continue
    seen.add(o.event.id)
    out.push({ key: o.key, title: o.event.title, date: o.date, days: dayNumber(o.date) - dayNumber(today) })
  }
  return out.slice(0, limit)
}

export function countdownLabel(days: number): string {
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  return `${days} days`
}
