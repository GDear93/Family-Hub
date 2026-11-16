import { useEffect } from 'react'
import { isNight } from '../lib/time'

/** Adds `.night` to <html> during night hours so the wall display goes dark. */
export function useNightMode(now: Date): boolean {
  const night = isNight(now)
  useEffect(() => {
    document.documentElement.classList.toggle('night', night)
  }, [night])
  return night
}
