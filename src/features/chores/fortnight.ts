import { addDays, occursOn, toRRule, WEEKDAYS, type Weekday } from '../../lib/recurrence'

const dayIndex = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7 // Monday = 0

/** The Monday of the week `date` is in. */
export const mondayOf = (date: string) => addDays(date, -dayIndex(date))

export interface FortnightOption {
  /** The chore's start date: fortnights are counted from the Monday of this date's week. */
  start: string
  /** The first date it falls on, for the button label. */
  first: string
}

/**
 * The two ways an every-other-week chore can line up: starting with the next chosen day
 * (this week, or next if this week's have passed), or the week after.
 */
export function fortnightOptions(today: string, days: Weekday[]): [FortnightOption, FortnightOption] | null {
  if (days.length === 0) return null
  let next = today
  while (!days.includes(WEEKDAYS[dayIndex(next)])) next = addDays(next, 1)
  const weekA = mondayOf(next)
  const firstIn = (monday: string, from: string) => {
    for (let i = 0; i < 7; i++) {
      const d = addDays(monday, i)
      if (d >= from && days.includes(WEEKDAYS[i])) return d
    }
    return from
  }
  return [
    { start: weekA < today ? today : weekA, first: next },
    { start: addDays(weekA, 7), first: firstIn(addDays(weekA, 7), today) },
  ]
}

/** Which option an existing fortnightly chore matches (so editing keeps its weeks). */
export function matchingOption(options: [FortnightOption, FortnightOption], rrule: string, start: string): 0 | 1 {
  return occursOn(rrule, start, options[0].first) ? 0 : 1
}

export const fortnightRule = (days: Weekday[]) => toRRule({ kind: 'weekly', interval: 2, days })
