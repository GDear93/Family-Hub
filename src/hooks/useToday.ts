import { useEffect, useState } from 'react'
import { todayInZone } from '../lib/time'

/** Today's date in the household timezone. Only re-renders when the date changes, not every tick. */
export function useToday(tz?: string): string {
  const [today, setToday] = useState(() => todayInZone(new Date(), tz))
  useEffect(() => {
    const check = () => setToday(todayInZone(new Date(), tz))
    check()
    const id = setInterval(check, 15_000)
    return () => clearInterval(id)
  }, [tz])
  return today
}
