import { describe, expect, it } from 'vitest'
import { choiceFor, rruleFor } from './repeat'

describe('event repeat choices', () => {
  it('builds rules from the start date', () => {
    expect(rruleFor('none', '2026-12-21')).toBeNull()
    expect(rruleFor('weekly', '2026-12-21')).toBe('FREQ=WEEKLY;BYDAY=MO')
    expect(rruleFor('fortnightly', '2026-12-24')).toBe('FREQ=WEEKLY;BYDAY=TH;INTERVAL=2')
    expect(rruleFor('yearly', '2023-11-12')).toBe('FREQ=YEARLY')
  })
  it('reads rules back into choices', () => {
    for (const c of ['none', 'daily', 'weekly', 'fortnightly', 'monthly', 'yearly'] as const) {
      expect(choiceFor(rruleFor(c, '2026-12-21'))).toBe(c)
    }
  })
})
