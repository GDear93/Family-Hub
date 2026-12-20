import { describe, expect, it } from 'vitest'
import { fromGoogle, parseRecurrence, toGoogle, type GoogleEvent, type LocalEvent } from '../../supabase/functions/_shared/google.ts'

const tz = 'Europe/London'
const members = new Set(['m1', 'm2'])

describe('fromGoogle', () => {
  it('maps a timed event', () => {
    const r = fromGoogle({ id: 'g1', summary: ' Dentist ', location: 'High St', start: { dateTime: '2026-12-21T09:00:00Z' }, end: { dateTime: '2026-12-21T09:30:00Z' }, extendedProperties: { private: { fhMembers: 'm1,zzz' } } }, tz, members)
    expect(r).toMatchObject({ kind: 'event', googleId: 'g1', memberIds: ['m1'], fields: { title: 'Dentist', location: 'High St', all_day: false, starts_at: '2026-12-21T09:00:00.000Z', ends_at: '2026-12-21T09:30:00.000Z', rrule: null, read_only: false } })
  })

  it('stores all-day events as household-local midnights, end exclusive', () => {
    const r = fromGoogle({ id: 'g2', summary: 'Holiday', start: { date: '2027-06-01' }, end: { date: '2027-06-04' } }, tz, members)
    if (r.kind === 'cancelled') throw new Error()
    expect(r.fields).toMatchObject({ all_day: true, starts_at: '2027-05-31T23:00:00.000Z', ends_at: '2027-06-03T23:00:00.000Z' })
    expect(r.memberIds).toBeNull()
  })

  it('reads a weekly series with exceptions removed', () => {
    const r = fromGoogle({ id: 'g3', summary: 'Swimming', start: { dateTime: '2026-12-21T17:00:00Z', timeZone: tz }, end: { dateTime: '2026-12-21T18:00:00Z' }, recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=MO', 'EXDATE;TZID=Europe/London:20261228T170000'] }, tz, members)
    if (r.kind === 'cancelled') throw new Error()
    expect(r.fields).toMatchObject({ rrule: 'FREQ=WEEKLY;BYDAY=MO', exdates: ['2026-12-28'], read_only: false })
  })

  it('marks rules it cannot show as read-only, first occurrence only', () => {
    const r = fromGoogle({ id: 'g4', summary: 'Book club', start: { dateTime: '2026-12-08T19:00:00Z' }, end: { dateTime: '2026-12-08T21:00:00Z' }, recurrence: ['RRULE:FREQ=MONTHLY;BYDAY=2TU'] }, tz, members)
    if (r.kind === 'cancelled') throw new Error()
    expect(r.fields).toMatchObject({ rrule: null, read_only: true })
  })

  it('recognises moved and cancelled occurrences', () => {
    const moved = fromGoogle({ id: 'g3_20261221T170000Z', recurringEventId: 'g3', originalStartTime: { dateTime: '2026-12-21T17:00:00Z' }, summary: 'Swimming', start: { dateTime: '2026-12-22T17:00:00Z' }, end: { dateTime: '2026-12-22T18:00:00Z' } }, tz, members)
    expect(moved).toMatchObject({ kind: 'exception', recurringEventId: 'g3', originalDate: '2026-12-21' })
    expect(fromGoogle({ id: 'x', status: 'cancelled', recurringEventId: 'g3', originalStartTime: { dateTime: '2026-12-28T17:00:00Z' } }, tz, members)).toEqual({ kind: 'cancelled', googleId: 'x', recurringEventId: 'g3', originalDate: '2026-12-28' })
  })
})

describe('parseRecurrence', () => {
  it('handles date and UTC exdates and RDATE', () => {
    expect(parseRecurrence(['RRULE:FREQ=DAILY;COUNT=5', 'EXDATE;VALUE=DATE:20261222,20261223', 'EXDATE:20261224T000000Z'], '2026-12-20', tz)).toEqual({ rrule: 'FREQ=DAILY;UNTIL=20261224', exdates: ['2026-12-22', '2026-12-23', '2026-12-24'], supported: true })
    expect(parseRecurrence(['RRULE:FREQ=DAILY', 'RDATE:20270101T090000Z'], '2026-12-20', tz).supported).toBe(false)
  })
})

describe('toGoogle', () => {
  const base: LocalEvent = { id: 'e1', title: 'Swimming', notes: null, location: null, all_day: false, starts_at: '2026-12-21T17:00:00.000Z', ends_at: '2026-12-21T18:00:00.000Z', rrule: 'FREQ=WEEKLY;BYDAY=MO', exdates: ['2026-12-28'] }

  it('writes times in the household timezone with recurrence and members', () => {
    expect(toGoogle(base, ['m1'], tz)).toEqual({
      summary: 'Swimming',
      description: '',
      location: '',
      start: { dateTime: '2026-12-21T17:00:00.000Z', timeZone: tz, date: null },
      end: { dateTime: '2026-12-21T18:00:00.000Z', timeZone: tz, date: null },
      extendedProperties: { private: { fhId: 'e1', fhMembers: 'm1' } },
      recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=MO', 'EXDATE;TZID=Europe/London:20261228T170000'],
    })
  })

  it('writes all-day dates and clears recurrence on one-offs', () => {
    const g = toGoogle({ ...base, all_day: true, starts_at: '2027-05-31T23:00:00.000Z', ends_at: '2027-06-03T23:00:00.000Z', rrule: null, exdates: [] }, [], tz)
    expect(g).toMatchObject({ start: { date: '2027-06-01', dateTime: null }, end: { date: '2027-06-04', dateTime: null }, recurrence: [] })
  })

  it('round-trips through fromGoogle', () => {
    const g = toGoogle(base, ['m2'], tz) as unknown as GoogleEvent
    const back = fromGoogle({ ...g, id: 'g9', start: { dateTime: base.starts_at }, end: { dateTime: base.ends_at } }, tz, members)
    if (back.kind === 'cancelled') throw new Error()
    expect(back.fields).toMatchObject({ title: base.title, starts_at: base.starts_at, rrule: base.rrule, exdates: base.exdates })
    expect(back.memberIds).toEqual(['m2'])
  })
})
