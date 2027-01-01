import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays } from '../../lib/recurrence'
import type { CalendarEvent, Member } from '../../lib/types'
import { TimeGrid } from '../calendar/TimeGrid'
import { fmt } from '../calendar/dates'
import { useMediaQuery } from '../../hooks/useMediaQuery'

const TITLES = ['Today', 'Today and tomorrow', 'Next three days', 'Next four days', 'Next five days']

/**
 * The Today screen's calendar tile: one to five days as a time grid on iPad (three unless
 * changed), two on a phone, steppable a day at a time. The grid scrolls inside the tile and starts at the current time.
 */
export const TodayCalendar = memo(function TodayCalendar({ events, members, today, tz, className = '', wideDays = 3 }: { events: CalendarEvent[]; members: Member[]; today: string; tz: string; className?: string; /** Days shown on iPad. */ wideDays?: number }) {
  const [offset, setOffset] = useState(0)
  const first = addDays(today, offset)
  const wide = useMediaQuery('(min-width: 768px)')
  const count = wide ? wideDays : 2
  const days = useMemo(() => Array.from({ length: count }, (_, i) => addDays(first, i)), [first, count])
  const last = days[days.length - 1]
  const title = offset === 0 ? TITLES[count - 1] : count === 1 ? fmt(first, { weekday: 'long', day: 'numeric', month: 'long' }) : `${fmt(first, { weekday: 'short', day: 'numeric', month: 'short' })} – ${fmt(last, { weekday: 'short', day: 'numeric', month: 'short' })}`
  const scroller = useRef<HTMLDivElement>(null)

  // Start the grid a little before now, so the morning doesn't push the afternoon out of view.
  useEffect(() => {
    const box = scroller.current
    const line = box?.querySelector<HTMLElement>('[data-now-line]')
    if (box && line) box.scrollTop = Math.max(0, line.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - box.clientHeight / 4)
  }, [offset])

  const btn = 'flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 night:text-slate-300 night:hover:bg-slate-800'
  return (
    <section aria-label="Calendar" className={`flex min-h-0 flex-col rounded-card bg-surface p-4 shadow-card ring-1 ring-slate-200/70 night:bg-slate-900 night:ring-slate-800 ${className}`}>
      <div className="flex items-center gap-1.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-sec-calendar text-white" aria-hidden="true">
          <CalendarDays className="h-4.5 w-4.5" strokeWidth={2.4} />
        </span>
        <h2 className="mr-auto ml-1 truncate text-base font-bold">{title}</h2>
        {offset !== 0 && (
          <button type="button" onClick={() => setOffset(0)} className="min-h-11 rounded-full px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 night:text-slate-300 night:hover:bg-slate-800">
            Today
          </button>
        )}
        <button type="button" aria-label="Previous day" onClick={() => setOffset((o) => o - 1)} className={btn}>
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <button type="button" aria-label="Next day" onClick={() => setOffset((o) => o + 1)} className={btn}>
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
        <Link to="/calendar" className="flex min-h-11 items-center gap-0.5 px-1 text-sm font-semibold text-slate-500 hover:text-slate-800 night:text-slate-400" aria-label="Open Calendar">
          Open
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <div ref={scroller} className="mt-2 max-h-[28rem] min-h-0 flex-1 overflow-y-auto md:max-h-none" data-testid="today-grid">
        <TimeGrid days={days} events={events} members={members} today={today} tz={tz} hourHeight={40} />
      </div>
    </section>
  )
})
