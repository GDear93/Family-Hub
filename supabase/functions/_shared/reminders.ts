// Works out which phone notifications are due right now. Pure (no I/O) so it's unit-tested;
// the notify Edge Function feeds it the household's data every minute and sends the result.
import { expandEvents, onDay, timeLabel, type EventLike } from './expand.ts'
import { addDays, occursOn } from './recurrence.ts'
import { dateIn, timeIn, zonedToUtc } from './zoned.ts'

/** A notification counts as due for this long after its time, so a missed run still sends it. */
export const DUE_WINDOW_MS = 10 * 60 * 1000

export interface ReminderEvent extends EventLike {
  location: string | null
  reminder_minutes: number | null
  member_ids: string[]
}

export interface ReminderChore {
  id: string
  title: string
  rrule: string
  start_date: string
  assignee_ids: string[]
}

export interface MemberSettings {
  member_id: string
  /** 'HH:MM' or null when switched off. */
  morning_time: string | null
  evening_time: string | null
  event_reminders: boolean
}

export interface PlanInput {
  now: Date
  tz: string
  members: { id: string; display_name: string }[]
  settings: MemberSettings[]
  /** Members with at least one device that has notifications on. */
  subscribedMemberIds: string[]
  events: ReminderEvent[]
  chores: ReminderChore[]
  /** Chores already done today. */
  completedChoreIds: string[]
  /** Tonight's dinner (recipe titles or notes). */
  dinners: string[]
}

export interface Notice {
  /** Unique per notification and person: used so nothing is sent twice. */
  key: string
  memberId: string
  title: string
  body: string
  url: string
}

const isDue = (at: Date, now: Date) => at.getTime() <= now.getTime() && at.getTime() > now.getTime() - DUE_WINDOW_MS

function list(items: string[], max: number): string {
  if (items.length <= max) return items.join(', ')
  return `${items.slice(0, max).join(', ')} +${items.length - max} more`
}

function openChoresFor(input: PlanInput, today: string, memberId: string): ReminderChore[] {
  return input.chores.filter(
    (c) =>
      occursOn(c.rrule, c.start_date, today) &&
      !input.completedChoreIds.includes(c.id) &&
      (c.assignee_ids.length === 0 || c.assignee_ids.includes(memberId)),
  )
}

function minutesLabel(m: number): string {
  if (m === 0) return 'Starting now'
  if (m < 60) return `In ${m} minutes`
  if (m === 60) return 'In 1 hour'
  if (m < 1440) return `In ${m / 60} hours`
  return 'Tomorrow'
}

export function planNotifications(input: PlanInput): Notice[] {
  const { now, tz } = input
  const today = dateIn(now, tz)
  const notices: Notice[] = []
  const subscribed = new Set(input.subscribedMemberIds)
  const settingsFor = (id: string) => input.settings.find((s) => s.member_id === id)
  const nameOf = (id: string) => input.members.find((m) => m.id === id)?.display_name ?? ''

  for (const memberId of subscribed) {
    const s = settingsFor(memberId)
    if (!s) continue

    if (s.morning_time && isDue(zonedToUtc(today, s.morning_time.slice(0, 5), tz), now)) {
      const todays = onDay(expandEvents(input.events, today, today, tz), today, tz)
      const lines = todays.slice(0, 4).map((o) => `${o.allDay ? 'All day' : timeLabel(o, today, tz)} ${o.event.title}`)
      if (todays.length > 4) lines.push(`+${todays.length - 4} more`)
      const chores = openChoresFor(input, today, memberId)
      if (chores.length) lines.push(`Chores: ${list(chores.map((c) => c.title), 3)}`)
      if (input.dinners.length) lines.push(`Tea: ${input.dinners.join(', ')}`)
      notices.push({
        key: `morning:${memberId}:${today}`,
        memberId,
        title: `Good morning${nameOf(memberId) ? `, ${nameOf(memberId)}` : ''}`,
        body: lines.length ? lines.join('\n') : 'Nothing planned today.',
        url: '/',
      })
    }

    if (s.evening_time && isDue(zonedToUtc(today, s.evening_time.slice(0, 5), tz), now)) {
      const chores = openChoresFor(input, today, memberId)
      if (chores.length) {
        notices.push({
          key: `evening:${memberId}:${today}`,
          memberId,
          title: chores.length === 1 ? '1 chore still to do' : `${chores.length} chores still to do`,
          body: list(chores.map((c) => c.title), 4),
          url: '/chores',
        })
      }
    }
  }

  const withReminders = input.events.filter((e) => e.reminder_minutes != null)
  if (withReminders.length) {
    for (const o of expandEvents(withReminders, addDays(today, -1), addDays(today, 2), tz)) {
      const m = o.event.reminder_minutes as number
      const at = o.allDay ? (m >= 1440 ? zonedToUtc(addDays(o.date, -1), '18:00', tz) : zonedToUtc(o.date, '08:00', tz)) : new Date(o.start.getTime() - m * 60_000)
      if (!isDue(at, now)) continue
      const body = o.allDay
        ? m >= 1440 ? 'Tomorrow (all day)' : 'Today (all day)'
        : `${m >= 1440 ? `Tomorrow at ${timeIn(o.start, tz)}` : `${minutesLabel(m)} · ${timeIn(o.start, tz)}`}`
      const who = o.event.member_ids.length ? o.event.member_ids : [...subscribed]
      for (const memberId of who) {
        if (!subscribed.has(memberId) || settingsFor(memberId)?.event_reminders === false) continue
        notices.push({
          key: `event:${o.key}:${m}:${memberId}`,
          memberId,
          title: o.event.title,
          body: o.event.location ? `${body} · ${o.event.location}` : body,
          url: '/calendar',
        })
      }
    }
  }

  return notices
}
