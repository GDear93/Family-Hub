import { describeRepeat, parseRRule, toRRule, WEEKDAYS, weekdayIndex, type Repeat } from '../../lib/recurrence'

export type RepeatChoice = 'none' | 'daily' | 'weekly' | 'fortnightly' | 'monthly' | 'yearly' | 'custom'

export const REPEAT_LABELS: Record<RepeatChoice, string> = {
  none: "Doesn't repeat",
  daily: 'Every day',
  weekly: 'Every week',
  fortnightly: 'Every 2 weeks',
  monthly: 'Every month',
  yearly: 'Every year',
  custom: 'As set in Google Calendar',
}

/** The form's choice for an event's rule. Rules the simple choices can't express exactly (several
 *  weekdays, an end date, every 3 weeks…, usually made in Google Calendar) are 'custom' and kept as they are. */
export function choiceFor(rrule: string | null, startDate?: string): RepeatChoice {
  if (!rrule) return 'none'
  const r = parseRRule(rrule)
  if (startDate) {
    const simple = (['daily', 'weekly', 'fortnightly', 'monthly', 'yearly'] as const).find((c) => rruleFor(c, startDate) === toRRule(r))
    if (!simple) return 'custom'
    return simple
  }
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
    custom: null,
  }
  const r = map[choice]
  return r ? toRRule(r) : null
}


/** Label for a custom rule, e.g. "Mon, Wed and Fri, until 1 March 2027". */
export function customLabel(rrule: string, startDate: string): string {
  return describeRepeat(rrule, startDate)
}
