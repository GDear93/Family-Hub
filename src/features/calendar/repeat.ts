import { parseRRule, toRRule, WEEKDAYS, weekdayIndex, type Repeat } from '../../lib/recurrence'

export type RepeatChoice = 'none' | 'daily' | 'weekly' | 'fortnightly' | 'monthly' | 'yearly'

export const REPEAT_LABELS: Record<RepeatChoice, string> = {
  none: "Doesn't repeat",
  daily: 'Every day',
  weekly: 'Every week',
  fortnightly: 'Every 2 weeks',
  monthly: 'Every month',
  yearly: 'Every year',
}

export function choiceFor(rrule: string | null): RepeatChoice {
  if (!rrule) return 'none'
  const r = parseRRule(rrule)
  if (r.kind === 'weekly') return r.interval === 2 ? 'fortnightly' : 'weekly'
  if (r.kind === 'monthly' || r.kind === 'yearly' || r.kind === 'daily') return r.kind
  return 'none'
}

/** Builds the RRULE for a choice; weekly repeats use the weekday of the start date. */
export function rruleFor(choice: RepeatChoice, startDate: string): string | null {
  const day = WEEKDAYS[weekdayIndex(startDate)]
  const map: Record<RepeatChoice, Repeat | null> = {
    none: null,
    daily: { kind: 'daily', interval: 1 },
    weekly: { kind: 'weekly', interval: 1, days: [day] },
    fortnightly: { kind: 'weekly', interval: 2, days: [day] },
    monthly: { kind: 'monthly', interval: 1 },
    yearly: { kind: 'yearly', interval: 1 },
  }
  const r = map[choice]
  return r ? toRRule(r) : null
}

