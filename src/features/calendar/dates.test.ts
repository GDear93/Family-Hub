import { describe, expect, it } from 'vitest'
import { addMonths, fmt, monthGrid, startOfWeek } from './dates'

describe('calendar dates', () => {
  it('weeks start on Monday', () => {
    expect(startOfWeek('2026-12-19')).toBe('2026-12-14')
    expect(startOfWeek('2026-12-21')).toBe('2026-12-21')
    expect(startOfWeek('2026-12-27')).toBe('2026-12-21')
  })
  it('moves by months across years', () => {
    expect(addMonths('2026-12-19', 1)).toBe('2027-01-01')
    expect(addMonths('2026-01-31', -1)).toBe('2025-12-01')
  })
  it('builds a Monday-first month grid', () => {
    const grid = monthGrid('2026-12-19')
    expect(grid[0]).toBe('2026-11-30')
    expect(grid).toHaveLength(42)
    expect(grid).toContain('2026-12-31')
  })
  it('formats in UK style', () => {
    expect(fmt('2026-12-21', { weekday: 'long', day: 'numeric', month: 'long' })).toBe('Monday 21 December')
  })
})
