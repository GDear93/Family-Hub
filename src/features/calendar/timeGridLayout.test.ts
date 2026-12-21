import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../../lib/types'
import { expandEvents } from './expand'
import { hourRange, layoutDay } from './timeGridLayout'

const tz = 'Europe/London'
const ev = (id: string, s: string, e: string, all_day = false): CalendarEvent => ({ id, title: id, notes: null, location: null, all_day, starts_at: s, ends_at: e, rrule: null, exdates: [], member_ids: [] })

describe('layoutDay', () => {
  it('places events by time and side by side when they overlap', () => {
    const events = [
      ev('a', '2026-12-21T09:00:00Z', '2026-12-21T10:00:00Z'),
      ev('b', '2026-12-21T09:30:00Z', '2026-12-21T11:00:00Z'),
      ev('c', '2026-12-21T12:00:00Z', '2026-12-21T12:15:00Z'),
      ev('d', '2026-12-21T00:00:00Z', '2026-12-22T00:00:00Z', true),
    ]
    const placed = layoutDay(expandEvents(events, '2026-12-21', '2026-12-21', tz), '2026-12-21', tz)
    expect(placed.map((p) => [p.o.event.id, p.startMin, p.endMin, p.col, p.cols])).toEqual([
      ['a', 540, 600, 0, 2],
      ['b', 570, 660, 1, 2],
      ['c', 720, 750, 0, 1], // short events get at least 30 minutes of height
    ])
  })

  it('clips events that cross midnight and uses UK summer time', () => {
    const placed = layoutDay(expandEvents([ev('x', '2027-06-01T21:00:00Z', '2027-06-02T01:00:00Z')], '2027-06-01', '2027-06-02', tz), '2027-06-02', tz)
    expect(placed.map((p) => [p.startMin, p.endMin])).toEqual([[0, 120]])
  })

  it('stretches the visible hours to fit', () => {
    const placed = layoutDay(expandEvents([ev('e', '2026-12-21T06:00:00Z', '2026-12-21T07:00:00Z'), ev('f', '2026-12-21T21:30:00Z', '2026-12-21T22:30:00Z')], '2026-12-21', '2026-12-21', tz), '2026-12-21', tz)
    expect(hourRange(placed)).toEqual([6, 23])
  })
})
