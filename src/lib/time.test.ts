import { describe, expect, it } from 'vitest'
import { formatClock, formatLongDate, greeting, hourInZone, isNight, todayInZone } from './time'

describe('time helpers (Europe/London)', () => {
  it('uses GMT in winter', () => {
    expect(hourInZone(new Date('2026-12-01T08:30:00Z'))).toBe(8)
  })

  it('uses BST in summer', () => {
    expect(hourInZone(new Date('2026-07-01T08:30:00Z'))).toBe(9)
  })

  it('handles the October clock change', () => {
    // Clocks go back at 02:00 BST on 25 Oct 2026 (01:00 UTC).
    expect(hourInZone(new Date('2026-10-25T00:30:00Z'))).toBe(1) // 01:30 BST
    expect(hourInZone(new Date('2026-10-25T01:30:00Z'))).toBe(1) // 01:30 GMT
  })

  it('detects night across midnight', () => {
    expect(isNight(new Date('2026-12-01T22:00:00Z'))).toBe(true)
    expect(isNight(new Date('2026-12-01T03:00:00Z'))).toBe(true)
    expect(isNight(new Date('2026-12-01T07:00:00Z'))).toBe(false)
    expect(isNight(new Date('2026-12-01T20:59:00Z'))).toBe(false)
  })

  it('greets by time of day', () => {
    expect(greeting(new Date('2026-12-01T09:00:00Z'))).toBe('Good morning')
    expect(greeting(new Date('2026-12-01T13:00:00Z'))).toBe('Good afternoon')
    expect(greeting(new Date('2026-12-01T19:00:00Z'))).toBe('Good evening')
  })

  it('formats in UK style', () => {
    const d = new Date('2026-11-16T09:05:00Z')
    expect(formatClock(d)).toBe('09:05')
    expect(formatLongDate(d)).toBe('Monday 16 November')
  })
})

describe('todayInZone', () => {
  it('uses the household date, not UTC', () => {
    // 23:30 UTC on 30 June is already 1 July in London (BST).
    expect(todayInZone(new Date('2026-06-30T23:30:00Z'))).toBe('2026-07-01')
    expect(todayInZone(new Date('2026-12-31T23:30:00Z'))).toBe('2026-12-31')
  })
})
