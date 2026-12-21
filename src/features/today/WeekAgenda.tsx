import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays } from '../../lib/recurrence'
import type { CalendarEvent, Member } from '../../lib/types'
import { expandEvents, onDay, timeLabel, type Occurrence } from '../calendar/expand'
import { fmt, startOfWeek } from '../calendar/dates'

function colourFor(o: Occurrence, members: Member[]): string {
  return members.find((m) => m.id === o.event.member_ids[0])?.colour ?? '#94a3b8'
}

function sortDay(list: Occurrence[]): Occurrence[] {
  return [...list].sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime())
}

function EventRow({ o, day, members, tz, compact }: { o: Occurrence; day: string; members: Member[]; tz: string; compact: boolean }) {
  const colour = colourFor(o, members)
  if (o.allDay) {
    return (
      <li className="truncate rounded-lg px-2 py-1 text-sm font-semibold text-white" style={{ backgroundColor: colour }} title={o.event.title}>
        {o.event.title}
      </li>
    )
  }
  return (
    <li className="flex gap-2 rounded-lg bg-slate-50 px-2 py-1.5 night:bg-slate-800/70">
      <span className="w-1 shrink-0 rounded-full" style={{ backgroundColor: colour }} aria-hidden="true" />
      <span className="min-w-0">
        <span className="block text-xs font-medium tabular-nums text-slate-500 night:text-slate-400">{timeLabel(o, day, tz)}</span>
        <span className={`block font-semibold leading-snug text-slate-900 night:text-slate-100 ${compact ? 'line-clamp-2 text-sm' : 'text-base'}`}>{o.event.title}</span>
      </span>
    </li>
  )
}

/**
 * The Today screen's main view: the whole week (Mon–Sun) as columns on iPad-sized screens,
 * and today plus the next two days as a list on phones.
 */
export function WeekAgenda({ events, members, today, tz }: { events: CalendarEvent[]; members: Member[]; today: string; tz: string }) {
  const [offset, setOffset] = useState(0)
  const weekStart = addDays(startOfWeek(today), offset * 7)
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const weekOcc = expandEvents(events, week[0], week[6], tz)
  // Phones show three days, so the lists below stay close at hand.
  const upcoming = Array.from({ length: 3 }, (_, i) => addDays(today, i))
  const upcomingOcc = expandEvents(events, upcoming[0], upcoming[2], tz)
  const title = offset === 0 ? 'This week' : offset === 1 ? 'Next week' : offset === -1 ? 'Last week' : `Week of ${fmt(weekStart, { day: 'numeric', month: 'long' })}`

  return (
    <section aria-label="Calendar" className="rounded-card bg-surface p-4 shadow-card ring-1 ring-slate-200/70 md:p-5 night:bg-slate-900 night:ring-slate-800">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-control bg-sec-calendar text-white" aria-hidden="true">
          <CalendarDays className="h-4.5 w-4.5" strokeWidth={2.4} />
        </span>
        <h2 className="mr-auto text-lg font-bold">
          <span className="md:hidden">Coming up</span>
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

      {/* iPad and wider: the whole week. */}
      <div className="mt-3 hidden grid-cols-7 gap-2 md:grid" data-testid="week-grid">
        {week.map((day) => {
          const isToday = day === today
          const list = sortDay(onDay(weekOcc, day, tz))
          return (
            <div key={day} className={`flex min-h-64 min-w-0 flex-col rounded-control p-2 ${isToday ? 'bg-brand-50 ring-2 ring-brand-500 night:bg-slate-800' : day < today ? 'bg-slate-50/60 opacity-70 night:bg-slate-800/30' : 'bg-slate-50/60 night:bg-slate-800/30'}`}>
              <p className={`mb-2 text-center text-sm font-bold ${isToday ? 'text-brand-700 night:text-brand-200' : 'text-slate-600 night:text-slate-300'}`}>
                {fmt(day, { weekday: 'short' })} <span className="tabular-nums">{fmt(day, { day: 'numeric' })}</span>
              </p>
              <ul className="space-y-1.5">
                {list.map((o) => (
                  <EventRow key={o.key} o={o} day={day} members={members} tz={tz} compact />
                ))}
              </ul>
            </div>
          )
        })}
      </div>

      {/* Phones: today and the next two days. */}
      <div className="mt-3 space-y-3 md:hidden">
        {upcoming.map((day) => {
          const list = sortDay(onDay(upcomingOcc, day, tz))
          if (list.length === 0 && day !== today) return null
          return (
            <div key={day}>
              <p className={`text-sm font-bold ${day === today ? 'text-brand-700 night:text-brand-200' : 'text-slate-600 night:text-slate-300'}`}>
                {day === today ? 'Today' : day === addDays(today, 1) ? 'Tomorrow' : fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}
              </p>
              {list.length === 0 ? (
                <p className="text-slate-500">Nothing planned.</p>
              ) : (
                <ul className="mt-1 space-y-1.5">
                  {list.map((o) => (
                    <EventRow key={o.key} o={o} day={day} members={members} tz={tz} compact={false} />
                  ))}
                </ul>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
