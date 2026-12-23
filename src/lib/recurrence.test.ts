import { describe, expect, it } from 'vitest'
import { addDays, describeRepeat, occursOn, parseRRule, toRRule, weekdayIndex, normaliseRRule } from './recurrence'

describe('date helpers', () => {
  it('knows weekdays (Monday = 0)', () => {
    expect(weekdayIndex('2026-12-21')).toBe(0) // Monday
    expect(weekdayIndex('2026-12-19')).toBe(5) // Saturday
    expect(weekdayIndex('2026-12-20')).toBe(6) // Sunday
  })

  it('adds days across month, year and clock-change boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29') // clocks go forward 28 Mar 2027
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26') // clocks went back 25 Oct 2026
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })
})

describe('parseRRule / toRRule', () => {
  it('round-trips the supported shapes', () => {
    for (const rule of ['FREQ=MONTHLY', 'FREQ=YEARLY;INTERVAL=2', 'ONCE', 'FREQ=DAILY', 'FREQ=DAILY;INTERVAL=3', 'FREQ=WEEKLY;BYDAY=MO,WE,FR', 'FREQ=WEEKLY;BYDAY=SA;INTERVAL=2']) {
      expect(toRRule(parseRRule(rule))).toBe(rule)
    }
  })

  it('tolerates an RRULE: prefix, lower case and day order', () => {
    expect(parseRRule('rrule:freq=weekly;byday=fr,mo')).toEqual({ kind: 'weekly', interval: 1, days: ['MO', 'FR'] })
  })
})

describe('occursOn', () => {
  it('daily chores happen every day from the start date', () => {
    expect(occursOn('FREQ=DAILY', '2026-12-19', '2026-12-18')).toBe(false)
    expect(occursOn('FREQ=DAILY', '2026-12-19', '2026-12-19')).toBe(true)
    expect(occursOn('FREQ=DAILY', '2026-12-19', '2027-06-01')).toBe(true)
  })

  it('every-N-days chores skip the days in between, across clock changes', () => {
    expect(occursOn('FREQ=DAILY;INTERVAL=3', '2026-10-23', '2026-10-26')).toBe(true)
    expect(occursOn('FREQ=DAILY;INTERVAL=3', '2026-10-23', '2026-10-25')).toBe(false)
    expect(occursOn('FREQ=DAILY;INTERVAL=3', '2027-03-26', '2027-03-29')).toBe(true)
  })

  it('weekly chores fall only on the chosen days', () => {
    const bins = 'FREQ=WEEKLY;BYDAY=TU'
    expect(occursOn(bins, '2026-12-01', '2026-12-22')).toBe(true) // Tuesday
    expect(occursOn(bins, '2026-12-01', '2026-12-23')).toBe(false)
  })

  it('fortnightly chores stay aligned to the start week', () => {
    const recycling = 'FREQ=WEEKLY;BYDAY=TH;INTERVAL=2'
    expect(occursOn(recycling, '2026-12-17', '2026-12-17')).toBe(true)
    expect(occursOn(recycling, '2026-12-17', '2026-12-24')).toBe(false)
    expect(occursOn(recycling, '2026-12-17', '2026-12-31')).toBe(true)
    // Started mid-week on a Saturday: the Thursday of the next week is week 1 (off), week after is on.
    expect(occursOn(recycling, '2026-12-19', '2026-12-24')).toBe(false)
    expect(occursOn(recycling, '2026-12-19', '2026-12-31')).toBe(true)
  })

  it('one-off chores happen only on their date', () => {
    expect(occursOn('ONCE', '2026-12-24', '2026-12-24')).toBe(true)
    expect(occursOn('ONCE', '2026-12-24', '2026-12-25')).toBe(false)
  })

  it('monthly events skip months without that day', () => {
    const rent = 'FREQ=MONTHLY'
    expect(occursOn(rent, '2026-01-31', '2026-03-31')).toBe(true)
    expect(occursOn(rent, '2026-01-31', '2026-02-28')).toBe(false)
    expect(occursOn(rent, '2026-01-31', '2026-04-30')).toBe(false)
    expect(occursOn('FREQ=MONTHLY;INTERVAL=3', '2026-01-15', '2026-04-15')).toBe(true)
    expect(occursOn('FREQ=MONTHLY;INTERVAL=3', '2026-01-15', '2026-03-15')).toBe(false)
  })

  it('yearly events repeat on the same date; 29 February only in leap years', () => {
    expect(occursOn('FREQ=YEARLY', '2023-11-12', '2027-11-12')).toBe(true)
    expect(occursOn('FREQ=YEARLY', '2023-11-12', '2027-11-13')).toBe(false)
    expect(occursOn('FREQ=YEARLY', '2024-02-29', '2027-02-28')).toBe(false)
    expect(occursOn('FREQ=YEARLY', '2024-02-29', '2028-02-29')).toBe(true)
  })

  it('weekly with no days never occurs', () => {
    expect(occursOn('FREQ=WEEKLY', '2026-12-01', '2026-12-22')).toBe(false)
  })
})

describe('describeRepeat', () => {
  it('reads naturally', () => {
    expect(describeRepeat('FREQ=DAILY', '2026-12-19')).toBe('Every day')
    expect(describeRepeat('FREQ=DAILY;INTERVAL=2', '2026-12-19')).toBe('Every 2 days')
    expect(describeRepeat('FREQ=WEEKLY;BYDAY=MO,WE,FR', '2026-12-19')).toBe('Mon, Wed and Fri')
    expect(describeRepeat('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', '2026-12-19')).toBe('Weekdays')
    expect(describeRepeat('FREQ=WEEKLY;BYDAY=TH;INTERVAL=2', '2026-12-19')).toBe('Every 2 weeks on Thu')
    expect(describeRepeat('ONCE', '2026-12-20')).toBe('Once on 20 December')
    expect(describeRepeat('FREQ=MONTHLY', '2026-12-21')).toBe('Every month on the 21st')
    expect(describeRepeat('FREQ=MONTHLY', '2026-12-12')).toBe('Every month on the 12th')
    expect(describeRepeat('FREQ=YEARLY', '2023-11-12')).toBe('Every year on 12 November')
  })
})

describe('UNTIL and outside rules', () => {
  it('stops after UNTIL', () => {
    expect(occursOn('FREQ=DAILY;UNTIL=20261222', '2026-12-20', '2026-12-22')).toBe(true)
    expect(occursOn('FREQ=DAILY;UNTIL=20261222T235959Z', '2026-12-20', '2026-12-23')).toBe(false)
    expect(toRRule(parseRRule('FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270301'))).toBe('FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270301')
    expect(describeRepeat('FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270301', '2026-12-21')).toBe('Mon and Wed, until 1 March 2027')
  })

  it.each([
    ['RRULE:FREQ=WEEKLY;BYDAY=TU', '2026-12-22', 'FREQ=WEEKLY;BYDAY=TU'],
    ['FREQ=WEEKLY;WKST=SU;BYDAY=MO,FR', '2026-12-21', 'FREQ=WEEKLY;BYDAY=MO,FR'],
    ['FREQ=WEEKLY', '2026-12-23', 'FREQ=WEEKLY;BYDAY=WE'],
    ['FREQ=DAILY;COUNT=3', '2026-12-20', 'FREQ=DAILY;UNTIL=20261222'],
    ['FREQ=WEEKLY;BYDAY=MO,WE;COUNT=3', '2026-12-21', 'FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261228'],
    ['FREQ=MONTHLY;BYMONTHDAY=15', '2026-12-15', 'FREQ=MONTHLY'],
    ['FREQ=YEARLY;BYMONTH=11;BYMONTHDAY=12', '2023-11-12', 'FREQ=YEARLY'],
    ['FREQ=MONTHLY;BYDAY=2TU', '2026-12-08', null],
    ['FREQ=HOURLY', '2026-12-08', null],
    ['FREQ=MONTHLY;BYMONTHDAY=1,15', '2026-12-01', null],
  ])('normalises %s', (rule, start, want) => {
    expect(normaliseRRule(rule, start)).toBe(want)
  })
})

describe('monthly on the last day', () => {
  const rule = toRRule({ kind: 'monthly', interval: 1, lastDay: true })
  it('round-trips and describes', () => {
    expect(rule).toBe('FREQ=MONTHLY;BYMONTHDAY=-1')
    expect(parseRRule(rule)).toEqual({ kind: 'monthly', interval: 1, lastDay: true })
    expect(describeRepeat(rule, '2027-01-31')).toBe('Every month on the last day')
  })
  it('falls on the last day of short months and leap years', () => {
    expect(occursOn(rule, '2027-01-31', '2027-02-28')).toBe(true)
    expect(occursOn(rule, '2027-01-31', '2028-02-29')).toBe(true)
    expect(occursOn(rule, '2027-01-31', '2028-02-28')).toBe(false)
    expect(occursOn(rule, '2027-01-31', '2027-04-30')).toBe(true)
    expect(occursOn(rule, '2027-01-31', '2027-05-30')).toBe(false)
  })
  it('respects every 3 months', () => {
    const q = toRRule({ kind: 'monthly', interval: 3, lastDay: true })
    expect(occursOn(q, '2027-01-31', '2027-04-30')).toBe(true)
    expect(occursOn(q, '2027-01-31', '2027-02-28')).toBe(false)
  })
  it('accepts it from Google', () => {
    expect(normaliseRRule('FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=2', '2027-01-31')).toBe('FREQ=MONTHLY;BYMONTHDAY=-1;UNTIL=20270228')
  })
})

describe('monthly on a date', () => {
  it('repeats on that day each month', () => {
    const rule = toRRule({ kind: 'monthly', interval: 1 })
    expect(occursOn(rule, '2027-01-15', '2027-02-15')).toBe(true)
    expect(occursOn(rule, '2027-01-15', '2027-02-16')).toBe(false)
    expect(describeRepeat(rule, '2027-01-15')).toBe('Every month on the 15th')
  })
})
