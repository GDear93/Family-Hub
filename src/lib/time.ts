import { formatter } from '../../supabase/functions/_shared/zoned.ts'

/** Household timezone. Phase 1 moves this onto the households table. */
export const HOUSEHOLD_TZ = 'Europe/London'

/** Hour (0-23) of `date` in the household timezone, independent of the device's own timezone. */
export function hourInZone(date: Date, timeZone = HOUSEHOLD_TZ): number {
  const parts = formatter('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone }).formatToParts(date)
  return Number(parts.find((p) => p.type === 'hour')?.value ?? 0)
}

/** Night runs 21:00–06:59 by default: the wall display dims to a dark theme. */
export function isNight(date: Date, startHour = 21, endHour = 7, timeZone = HOUSEHOLD_TZ): boolean {
  const h = hourInZone(date, timeZone)
  return startHour > endHour ? h >= startHour || h < endHour : h >= startHour && h < endHour
}

export function greeting(date: Date, timeZone = HOUSEHOLD_TZ): string {
  const h = hourInZone(date, timeZone)
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

export function formatClock(date: Date, timeZone = HOUSEHOLD_TZ): string {
  return formatter('en-GB', { hour: '2-digit', minute: '2-digit', timeZone }).format(date)
}

export function formatLongDate(date: Date, timeZone = HOUSEHOLD_TZ): string {
  return formatter('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(date)
}

/** Today's calendar date ('YYYY-MM-DD') in the household timezone. */
export function todayInZone(now: Date = new Date(), timeZone = HOUSEHOLD_TZ): string {
  return formatter('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(now)
}
