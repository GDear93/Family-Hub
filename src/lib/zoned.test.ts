import { describe, expect, it } from 'vitest'
import { dateIn, timeIn, zonedToUtc, zoneOffsetMs } from './zoned'

describe('zoned time (Europe/London)', () => {
  it('knows GMT and BST offsets', () => {
    expect(zoneOffsetMs(new Date('2026-12-21T12:00:00Z'))).toBe(0)
    expect(zoneOffsetMs(new Date('2026-07-01T12:00:00Z'))).toBe(3_600_000)
  })

  it('turns local wall time into the right instant in winter and summer', () => {
    expect(zonedToUtc('2026-12-21', '09:00').toISOString()).toBe('2026-12-21T09:00:00.000Z')
    expect(zonedToUtc('2026-07-01', '09:00').toISOString()).toBe('2026-07-01T08:00:00.000Z')
  })

  it('handles the clock-change days', () => {
    expect(zonedToUtc('2027-03-28', '00:00').toISOString()).toBe('2027-03-28T00:00:00.000Z') // still GMT
    expect(zonedToUtc('2027-03-28', '09:00').toISOString()).toBe('2027-03-28T08:00:00.000Z') // BST
    expect(zonedToUtc('2026-10-25', '09:00').toISOString()).toBe('2026-10-25T09:00:00.000Z') // back to GMT
    expect(timeIn(zonedToUtc('2027-03-28', '01:30'))).toBe('02:30') // skipped hour moves forward
  })

  it('reads local date and time from an instant', () => {
    expect(dateIn(new Date('2026-06-30T23:30:00Z'))).toBe('2026-07-01')
    expect(timeIn(new Date('2026-06-30T23:30:00Z'))).toBe('00:30')
  })
})
