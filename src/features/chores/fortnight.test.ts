import { describe, expect, it } from 'vitest'
import { occursOn } from '../../lib/recurrence'
import { fortnightOptions, fortnightRule, matchingOption, mondayOf } from './fortnight'

describe('fortnightly chores', () => {
  // Sat 26 Dec 2026
  const today = '2026-12-26'

  it('offers the next chosen day and the one a week later', () => {
    expect(mondayOf('2026-12-26')).toBe('2026-12-21')
    expect(fortnightOptions(today, ['TU'])).toEqual([
      { start: '2026-12-28', first: '2026-12-29' },
      { start: '2027-01-04', first: '2027-01-05' },
    ])
    // Today counts if it's a chosen day; the start never falls before today.
    expect(fortnightOptions(today, ['SA'])).toEqual([
      { start: '2026-12-26', first: '2026-12-26' },
      { start: '2026-12-28', first: '2027-01-02' },
    ])
    expect(fortnightOptions(today, [])).toBeNull()
  })

  it('repeats every other week from the chosen week, including across the new year', () => {
    const [a, b] = fortnightOptions(today, ['TU'])!
    const rule = fortnightRule(['TU'])
    expect(rule).toBe('FREQ=WEEKLY;BYDAY=TU;INTERVAL=2')
    expect(['2026-12-29', '2027-01-05', '2027-01-12', '2027-01-19'].map((d) => occursOn(rule, a.start, d))).toEqual([true, false, true, false])
    expect(['2026-12-29', '2027-01-05', '2027-01-12', '2027-01-19'].map((d) => occursOn(rule, b.start, d))).toEqual([false, true, false, true])
  })

  it('recognises which week an existing chore is on', () => {
    const rule = fortnightRule(['TU'])
    const later = fortnightOptions('2027-01-07', ['TU'])! // Thursday: next Tue is 12 Jan
    expect(matchingOption(later, rule, '2026-12-28')).toBe(0) // on 29 Dec, 12 Jan, …
    expect(matchingOption(later, rule, '2027-01-04')).toBe(1) // on 5 Jan, 19 Jan, …
  })
})
