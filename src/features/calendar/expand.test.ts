import { describe, expect, it, vi } from 'vitest'
import type { CalendarEvent } from '../../lib/types'
import { timeIn } from '../../lib/zoned'
import { expandEvents, onDay, timeLabel } from './expand'

const ev = (over: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'e', title: 'Event', notes: null, location: null, all_day: false,
  starts_at: '2026-12-21T09:00:00Z', ends_at: '2026-12-21T10:00:00Z', rrule: null, exdates: [], member_ids: [], ...over,
})

describe('expandEvents', () => {
  it('returns a one-off event inside the range only', () => {
    const e = ev({})
    expect(expandEvents([e], '2026-12-21', '2026-12-27')).toHaveLength(1)
    expect(expandEvents([e], '2026-12-22', '2026-12-27')).toHaveLength(0)
  })

  it('keeps a weekly 09:00 class at 09:00 local across the March clock change', () => {
    const swim = ev({ id: 'swim', starts_at: '2027-03-15T09:00:00Z', ends_at: '2027-03-15T10:00:00Z', rrule: 'FREQ=WEEKLY;BYDAY=MO' })
    const occ = expandEvents([swim], '2027-03-15', '2027-04-05')
    expect(occ.map((o) => o.date)).toEqual(['2027-03-15', '2027-03-22', '2027-03-29', '2027-04-05'])
    expect(occ.map((o) => timeIn(o.start))).toEqual(['09:00', '09:00', '09:00', '09:00'])
    expect(occ[2].start.toISOString()).toBe('2027-03-29T08:00:00.000Z') // BST
  })

  it('skips deleted occurrences', () => {
    const swim = ev({ rrule: 'FREQ=WEEKLY;BYDAY=MO', exdates: ['2026-12-28'] })
    expect(expandEvents([swim], '2026-12-21', '2027-01-04').map((o) => o.date)).toEqual(['2026-12-21', '2027-01-04'])
  })

  it('shows birthdays every year as all-day events', () => {
    const bday = ev({ id: 'b', title: 'Arthur birthday', all_day: true, starts_at: '2023-11-12T00:00:00Z', ends_at: '2023-11-13T00:00:00Z', rrule: 'FREQ=YEARLY' })
    const occ = expandEvents([bday], '2027-11-01', '2027-11-30')
    expect(occ).toHaveLength(1)
    expect(occ[0].date).toBe('2027-11-12')
    expect(onDay(occ, '2027-11-12')).toHaveLength(1)
    expect(onDay(occ, '2027-11-13')).toHaveLength(0)
  })

  it('shows a multi-day all-day event on each of its days, including in BST', () => {
    // 1–3 August 2027 holiday: local midnight 1 Aug (BST) to local midnight 4 Aug.
    const holiday = ev({ all_day: true, starts_at: '2027-07-31T23:00:00Z', ends_at: '2027-08-03T23:00:00Z' })
    const occ = expandEvents([holiday], '2027-08-01', '2027-08-07')
    expect(['2027-07-31', '2027-08-01', '2027-08-02', '2027-08-03', '2027-08-04'].map((d) => onDay(occ, d).length)).toEqual([0, 1, 1, 1, 0])
  })

  it('includes a repeating event that started before the range and runs into it', () => {
    const weekend = ev({ all_day: true, starts_at: '2026-12-19T00:00:00Z', ends_at: '2026-12-21T00:00:00Z', rrule: 'FREQ=WEEKLY;BYDAY=SA' })
    const occ = expandEvents([weekend], '2026-12-27', '2026-12-27') // Sunday
    expect(occ.map((o) => o.date)).toEqual(['2026-12-26'])
  })

  it('sorts all-day first, then by time', () => {
    const occ = expandEvents([ev({ id: 'late', title: 'Late', starts_at: '2026-12-21T18:00:00Z', ends_at: '2026-12-21T19:00:00Z' }), ev({ id: 'early', title: 'Early' }), ev({ id: 'day', title: 'Bins', all_day: true, starts_at: '2026-12-21T00:00:00Z', ends_at: '2026-12-22T00:00:00Z' })], '2026-12-21', '2026-12-21')
    expect(occ.map((o) => o.event.title)).toEqual(['Bins', 'Early', 'Late'])
  })
})

describe('timeLabel', () => {
  it('labels same-day, overnight and all-day events', () => {
    const [same] = expandEvents([ev({})], '2026-12-21', '2026-12-21')
    expect(timeLabel(same, '2026-12-21')).toBe('09:00–10:00')
    const [overnight] = expandEvents([ev({ starts_at: '2026-12-21T22:00:00Z', ends_at: '2026-12-22T07:00:00Z' })], '2026-12-21', '2026-12-22')
    expect(timeLabel(overnight, '2026-12-21')).toBe('from 22:00')
    expect(timeLabel(overnight, '2026-12-22')).toBe('until 07:00')
  })
})

describe('expandEvents with a big calendar', () => {
  const many = Array.from({ length: 800 }, (_, i) => {
    const start = Date.UTC(2024, 0, 1 + i * 2, 22, 30)
    const allDay = i % 3 === 0
    return {
      id: String(i), title: `E${i}`, all_day: allDay, exdates: [], rrule: i % 40 === 0 ? 'FREQ=WEEKLY;BYDAY=MO' : null,
      starts_at: new Date(start).toISOString(), ends_at: new Date(start + (i % 50 === 1 ? 9 * 86_400_000 : 3_600_000)).toISOString(),
    }
  })

  it('finds the same occurrences for a short range as for a long one', () => {
    for (const day of ['2026-03-28', '2026-03-29', '2026-10-25', '2027-01-01']) {
      const long = onDay(expandEvents(many as never, '2026-01-01', '2027-02-28'), day).map((o) => o.key)
      expect(onDay(expandEvents(many as never, day, day), day).map((o) => o.key)).toEqual(long)
    }
  })

  it('does not build a new date formatter per event', () => {
    expandEvents(many as never, '2027-01-01', '2027-01-03')
    const spy = vi.spyOn(Intl, 'DateTimeFormat')
    expandEvents(many as never, '2027-01-01', '2027-01-03')
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })
})
