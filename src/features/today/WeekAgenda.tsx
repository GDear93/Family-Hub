import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays } from '../../lib/recurrence'
import type { CalendarEvent, Member } from '../../lib/types'
import { TimeGrid } from '../calendar/TimeGrid'
import { fmt, startOfWeek } from '../calendar/dates'

/**
 * The Today screen's main view, laid out like a calendar app: the whole week (Mon–Sun) on
 * iPad-sized screens, today and the next two days on phones.
 */
export function WeekAgenda({ events, members, today, tz }: { events: CalendarEvent[]; members: Member[]; today: string; tz: string }) {
  const [offset, setOffset] = useState(0)
  const weekStart = addDays(startOfWeek(today), offset * 7)
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  // Phones show three days, so the lists below stay close at hand.
  const upcoming = Array.from({ length: 3 }, (_, i) => addDays(today, i))
  const title = offset === 0 ? 'This week' : offset === 1 ? 'Next week' : offset === -1 ? 'Last week' : `Week of ${fmt(weekStart, { day: 'numeric', month: 'long' })}`

  return (
    <section aria-label="Calendar" className="rounded-card bg-surface p-4 shadow-card ring-1 ring-slate-200/70 md:p-5 night:bg-slate-900 night:ring-slate-800">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-control bg-sec-calendar text-white" aria-hidden="true">
          <CalendarDays className="h-4.5 w-4.5" strokeWidth={2.4} />
        </span>
        <h2 className="mr-auto text-lg font-bold">
          <span className="md:hidden">Next 3 days</span>
          <span className="hidden md:inline">{title}</span>
        </h2>
        <div className="hidden items-center gap-1 md:flex">
          {offset !== 0 && (
            <button type="button" onClick={() => setOffset(0)} className="min-h-11 rounded-full px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 night:text-slate-300 night:hover:bg-slate-800">
              This week
            </button>
          )}
          <button type="button" aria-label="Previous week" onClick={() => setOffset((o) => o - 1)} className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 night:text-slate-300 night:hover:bg-slate-800">
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button type="button" aria-label="Next week" onClick={() => setOffset((o) => o + 1)} className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 night:text-slate-300 night:hover:bg-slate-800">
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <Link to="/calendar" className="flex min-h-11 items-center gap-0.5 px-1 text-sm font-semibold text-slate-500 hover:text-slate-800 night:text-slate-400">
          Open
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {/* iPad and wider: the whole week; phones: today and the next two days. */}
      <div className="mt-3 hidden md:block" data-testid="week-grid">
        <TimeGrid days={week} events={events} members={members} today={today} tz={tz} hourHeight={44} />
      </div>
      <div className="mt-3 md:hidden">
        <TimeGrid days={upcoming} events={events} members={members} today={today} tz={tz} hourHeight={44} />
      </div>
    </section>
  )
}
