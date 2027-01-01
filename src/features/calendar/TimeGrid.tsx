import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { timeIn } from '../../lib/zoned'
import type { CalendarEvent, Member } from '../../lib/types'
import { fmt } from './dates'
import { expandEvents, onDay, type Occurrence } from './expand'
import { hourRange, layoutDay } from './timeGridLayout'

const pad = (n: number) => String(n).padStart(2, '0')

function colourFor(o: Occurrence, members: Member[]): string {
  return members.find((m) => m.id === o.event.member_ids[0])?.colour ?? '#94a3b8'
}

/** Minutes since local midnight now, updated every minute (for the red "now" line). */
function useNowMinutes(tz: string): number {
  const read = () => {
    const [h, m] = timeIn(new Date(), tz).split(':').map(Number)
    return h * 60 + m
  }
  const [mins, setMins] = useState(read)
  useEffect(() => {
    const t = setInterval(() => setMins(read()), 60_000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tz])
  return mins
}

function Chip({ o, onOpen, children, className, style }: { o: Occurrence; onOpen?: (o: Occurrence) => void; children: ReactNode; className: string; style: CSSProperties }) {
  return onOpen ? (
    <button type="button" onClick={() => onOpen(o)} className={`${className} text-left`} style={style} aria-label={`${o.event.title}`}>
      {children}
    </button>
  ) : (
    <div className={className} style={style} title={o.event.title}>
      {children}
    </div>
  )
}

/**
 * A calendar-app style time grid: one column per day, hours down the side, timed events placed
 * by time (side by side when they overlap) and all-day events in a strip along the top.
 */
export function TimeGrid({ days, events, members, today, tz, hourHeight = 44, onOpen }: { days: string[]; events: CalendarEvent[]; members: Member[]; today: string; tz: string; hourHeight?: number; onOpen?: (o: Occurrence) => void }) {
  const perDay = useMemo(() => {
    const occ = expandEvents(events, days[0], days[days.length - 1], tz)
    return days.map((day) => {
      const list = onDay(occ, day, tz)
      return { day, allDay: list.filter((o) => o.allDay), placed: layoutDay(list, day, tz) }
    })
  }, [events, days, tz])
  const [from, to] = hourRange(perDay.flatMap((d) => d.placed))
  const hours = Array.from({ length: to - from }, (_, i) => from + i)
  const height = (to - from) * hourHeight
  const nowMin = useNowMinutes(tz)
  const hasAllDay = perDay.some((d) => d.allDay.length > 0)
  const cols = `3rem repeat(${days.length}, minmax(0, 1fr))`

  return (
    <div className="select-none" data-testid="time-grid">
      {/* Day headings and all-day events stay put while the hours scroll underneath. */}
      <div className="sticky top-0 z-20 bg-surface night:bg-slate-900" data-testid="time-grid-header">
      <div className="grid gap-px" style={{ gridTemplateColumns: cols }}>
        <div />
        {days.map((day) => {
          const isToday = day === today
          return (
            <div key={day} className="flex flex-col items-center pb-1.5">
              <span className={`text-xs font-semibold uppercase tracking-wide ${isToday ? 'text-brand-700 night:text-brand-200' : 'text-slate-500'}`}>{fmt(day, { weekday: 'short' })}</span>
              <span className={`mt-0.5 flex h-8 w-8 items-center justify-center rounded-full text-lg font-bold tabular-nums ${isToday ? 'bg-brand-600 text-white' : 'text-slate-800 night:text-slate-100'}`}>{fmt(day, { day: 'numeric' })}</span>
            </div>
          )
        })}
      </div>

      {/* All-day strip */}
      {hasAllDay && (
        <div className="grid gap-px border-y border-slate-200 py-1 night:border-slate-800" style={{ gridTemplateColumns: cols }}>
          <div className="pr-1 pt-1 text-right text-[10px] font-medium uppercase text-slate-400">All day</div>
          {perDay.map(({ day, allDay }) => (
            <div key={day} className="min-w-0 space-y-0.5 px-0.5">
              {allDay.map((o) => (
                <Chip key={o.key} o={o} onOpen={onOpen} className="block w-full truncate rounded-md px-1.5 py-0.5 text-xs font-semibold text-white" style={{ backgroundColor: colourFor(o, members) }}>
                  {o.event.title}
                </Chip>
              ))}
            </div>
          ))}
        </div>
      )}
      </div>

      {/* Hours */}
      <div className="relative grid" style={{ gridTemplateColumns: cols, height }}>
        <div className="relative">
          {hours.map((h, i) => (
            <span key={h} className={`absolute right-1.5 text-[11px] font-medium tabular-nums text-slate-400 ${i === 0 ? 'translate-y-0.5' : '-translate-y-1/2'}`} style={{ top: i * hourHeight }}>
              {`${pad(h)}:00`}
            </span>
          ))}
        </div>
        {perDay.map(({ day, placed }) => {
          const isToday = day === today
          return (
            <div key={day} className={`relative border-l border-slate-200 night:border-slate-800 ${isToday ? 'bg-brand-50/40 night:bg-slate-800/30' : ''}`}>
              {hours.map((h, i) => (
                <div key={h} className="absolute inset-x-0 border-t border-slate-200/80 night:border-slate-800" style={{ top: i * hourHeight }} />
              ))}
              {placed.map((p) => {
                const top = ((p.startMin - from * 60) / 60) * hourHeight
                const h = Math.max(((p.endMin - p.startMin) / 60) * hourHeight - 2, 18)
                const colour = colourFor(p.o, members)
                const short = h < 36
                return (
                  <Chip
                    onOpen={onOpen}
                    key={p.o.key}
                    o={p.o}
                    className="absolute overflow-hidden rounded-md border-l-[3px] px-1.5 py-0.5 text-xs leading-tight"
                    style={{
                      top: top + 1,
                      height: h,
                      left: `calc(${(p.col / p.cols) * 100}% + 2px)`,
                      width: `calc(${100 / p.cols}% - 4px)`,
                      borderColor: colour,
                      // Hex with alpha rather than color-mix, which Safari 15 (old iPads) lacks.
                      backgroundColor: /^#[0-9a-f]{6}$/i.test(colour) ? `${colour}33` : `color-mix(in srgb, ${colour} 20%, transparent)`,
                    }}
                  >
                    <span className="break-words font-semibold text-slate-900 night:text-slate-100">{p.o.event.title}</span>
                    {!short && <span className="block tabular-nums text-slate-600 night:text-slate-300">{`${pad(Math.floor(p.startMin / 60))}:${pad(p.startMin % 60)}`}</span>}
                  </Chip>
                )
              })}
              {isToday && nowMin >= from * 60 && nowMin <= to * 60 && (
                <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: ((nowMin - from * 60) / 60) * hourHeight }} aria-hidden="true" data-now-line>
                  <span className="-ml-1 h-2 w-2 rounded-full bg-red-500" />
                  <span className="h-0.5 flex-1 bg-red-500" />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
