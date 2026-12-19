import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../../lib/types'
import { countdownLabel, upcomingCountdowns } from './countdowns'

const ev = (id: string, starts_at: string, over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id, title: id, notes: null, location: null, all_day: true, starts_at, ends_at: new Date(Date.parse(starts_at) + 864e5).toISOString(), rrule: null, exdates: [], member_ids: [], countdown: true, ...over,
})

describe('upcomingCountdowns', () => {
  it('lists the next occurrence of each countdown event, soonest first', () => {
    const events = [
      ev('Cornwall', '2027-01-02T00:00:00Z'),
      ev('Arthur birthday', '2023-11-12T00:00:00Z', { rrule: 'FREQ=YEARLY' }),
      ev('Christmas', '2026-12-25T00:00:00Z'),
      ev('Past trip', '2026-12-01T00:00:00Z'),
      ev('Not counted', '2026-12-20T00:00:00Z', { countdown: false }),
    ]
    expect(upcomingCountdowns(events, '2026-12-19', 'Europe/London')).toEqual([
      { key: 'Christmas:2026-12-25', title: 'Christmas', date: '2026-12-25', days: 6 },
      { key: 'Cornwall:2027-01-02', title: 'Cornwall', date: '2027-01-02', days: 14 },
      { key: 'Arthur birthday:2027-11-12', title: 'Arthur birthday', date: '2027-11-12', days: 328 },
    ])
  })

  it('labels days simply', () => {
    expect([0, 1, 12].map(countdownLabel)).toEqual(['Today', 'Tomorrow', '12 days'])
  })
})
