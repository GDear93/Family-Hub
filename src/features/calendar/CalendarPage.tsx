import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button, Card, ErrorText, MemberDot, SignInNeeded, PageHeader } from '../../components/ui'
import { useNow } from '../../hooks/useNow'
import { useHousehold } from '../../household/context'
import { addDays } from '../../lib/recurrence'
import { supabase } from '../../lib/supabase'
import { HOUSEHOLD_TZ, todayInZone } from '../../lib/time'
import type { CalendarEvent, Member } from '../../lib/types'
import { addMonths, fmt, monthGrid, startOfMonth, startOfWeek } from './dates'
import { EventForm } from './EventForm'
import { expandEvents, onDay, timeLabel, type Occurrence } from './expand'
import { useEvents } from './useEvents'

type View = 'day' | 'week' | 'month'

function colourFor(o: Occurrence, members: Member[]): string {
  return members.find((m) => m.id === o.event.member_ids[0])?.colour ?? '#64748b'
}

function EventChip({ o, day, members, tz, onOpen, large = false }: { o: Occurrence; day: string; members: Member[]; tz: string; onOpen: (o: Occurrence) => void; large?: boolean }) {
  const colour = colourFor(o, members)
  const who = o.event.member_ids.map((id) => members.find((m) => m.id === id)).filter(Boolean) as Member[]
  return (
    <button
      type="button"
      onClick={() => onOpen(o)}
      className={`flex w-full items-stretch gap-2 rounded-lg text-left ${o.allDay ? 'text-white' : 'bg-surface ring-1 ring-slate-200 night:bg-slate-900 night:ring-slate-800'} ${large ? 'min-h-14 p-3' : 'min-h-11 p-2'}`}
      style={o.allDay ? { backgroundColor: colour } : undefined}
    >
      {!o.allDay && <span className="w-1 shrink-0 rounded-full" style={{ backgroundColor: colour }} aria-hidden="true" />}
      <span className="min-w-0 flex-1">
        <span className={`block text-xs ${o.allDay ? 'text-white/90' : 'text-slate-500'}`}>{timeLabel(o, day, tz)}</span>
        <span className={`block font-medium [overflow-wrap:anywhere] ${large ? 'text-lg' : 'text-sm'} ${large ? '' : 'line-clamp-3'}`}>{o.event.title}</span>
        {large && (who.length > 0 || o.event.location) && (
          <span className={`mt-1 flex flex-wrap items-center gap-2 text-sm ${o.allDay ? 'text-white/90' : 'text-slate-500'}`}>
            {who.map((m) => (
              <span key={m.id} className="flex items-center gap-1">
                {!o.allDay && <MemberDot colour={m.colour} size="h-2.5 w-2.5" />}
                {m.display_name}
              </span>
            ))}
            {o.event.location && <span>· {o.event.location}</span>}
          </span>
        )}
      </span>
    </button>
  )
}

export function CalendarPage() {
  const { household, members } = useHousehold()
  const tz = household?.timezone ?? HOUSEHOLD_TZ
  const today = todayInZone(useNow(60_000), tz)
  const { data: events, error, refresh } = useEvents(household?.id)
  const [view, setView] = useState<View>(() => (typeof window !== 'undefined' && window.matchMedia?.('(min-width: 768px)').matches ? 'week' : 'day'))
  const [anchor, setAnchor] = useState(today)
  const [editing, setEditing] = useState<{ event?: CalendarEvent; occurrenceDate?: string; date: string } | null>(null)

  const range = useMemo(() => {
    if (view === 'day') return { from: anchor, to: anchor }
    if (view === 'week') return { from: startOfWeek(anchor), to: addDays(startOfWeek(anchor), 6) }
    const grid = monthGrid(anchor)
    return { from: grid[0], to: grid[41] }
  }, [view, anchor])
  const occurrences = useMemo(() => expandEvents(events, range.from, range.to, tz), [events, range, tz])

  if (!household || !supabase) return <SignInNeeded title="Calendar" />

  const step = (dir: 1 | -1) => setAnchor((a) => (view === 'day' ? addDays(a, dir) : view === 'week' ? addDays(a, 7 * dir) : addMonths(a, dir)))
  const heading =
    view === 'day'
      ? fmt(anchor, { weekday: 'long', day: 'numeric', month: 'long', year: anchor.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' })
      : view === 'week'
        ? `${fmt(range.from, { day: 'numeric', month: range.from.slice(5, 7) === range.to.slice(5, 7) ? undefined : 'short' })}–${fmt(range.to, { day: 'numeric', month: 'short', year: 'numeric' })}`
        : fmt(startOfMonth(anchor), { month: 'long', year: 'numeric' })
  const open = (o: Occurrence) => setEditing({ event: o.event, occurrenceDate: o.date, date: o.date })
  const openDay = (d: string) => {
    setAnchor(d)
    setView('day')
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 md:p-8">
      <PageHeader title="Calendar" section="calendar">
        <div role="tablist" aria-label="View" className="flex rounded-full bg-slate-200/70 p-1 night:bg-slate-800">
          {(['day', 'week', 'month'] as View[]).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`min-h-10 rounded-full px-4 text-sm font-semibold capitalize transition-colors ${view === v ? 'bg-surface text-slate-900 shadow-sm night:bg-slate-700 night:text-white' : 'text-slate-600 night:text-slate-400'}`}>
              {v}
            </button>
          ))}
        </div>
        {!editing && <Button onClick={() => setEditing({ date: view === 'day' ? anchor : today })}>Add event</Button>}
      </PageHeader>

      {editing && (
        <Card title={editing.event ? 'Edit event' : 'New event'}>
          <EventForm
            key={editing.event?.id ?? 'new'}
            householdId={household.id}
            members={members}
            tz={tz}
            defaultDate={editing.date}
            event={editing.event}
            occurrenceDate={editing.occurrenceDate}
            onDone={() => {
              setEditing(null)
              void refresh()
            }}
          />
        </Card>
      )}

      <div className="flex items-center gap-2">
        <Button variant="secondary" className="w-11 px-0" aria-label="Previous" onClick={() => step(-1)}>
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </Button>
        <Button variant="secondary" onClick={() => setAnchor(today)}>
          Today
        </Button>
        <Button variant="secondary" className="w-11 px-0" aria-label="Next" onClick={() => step(1)}>
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </Button>
        <h2 className="ml-2 text-xl font-semibold" aria-live="polite">
          {heading}
        </h2>
      </div>
      <ErrorText>{error}</ErrorText>

      {view === 'day' && (
        <section aria-label="Day" className="space-y-2">
          {onDay(occurrences, anchor, tz).length === 0 ? (
            <p className="rounded-card bg-surface p-6 text-center text-slate-500 ring-1 ring-slate-200 night:bg-slate-900 night:ring-slate-800">Nothing planned.</p>
          ) : (
            onDay(occurrences, anchor, tz).map((o) => <EventChip key={o.key} o={o} day={anchor} members={members} tz={tz} onOpen={open} large />)
          )}
        </section>
      )}

      {view === 'week' && (
        <section aria-label="Week" className="grid gap-2 md:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => addDays(range.from, i)).map((d) => {
            const dayOcc = onDay(occurrences, d, tz)
            const isToday = d === today
            return (
              <div key={d} className={`min-h-40 rounded-card p-2 ring-1 ${isToday ? 'bg-brand-50 ring-brand-600 night:bg-slate-900' : 'bg-slate-100 ring-slate-200 night:bg-slate-950 night:ring-slate-800'}`}>
                <button type="button" onClick={() => openDay(d)} className="mb-2 flex min-h-11 w-full items-baseline gap-2 px-1 text-left">
                  <span className="text-sm font-semibold uppercase text-slate-500">{fmt(d, { weekday: 'short' })}</span>
                  <span className={`text-2xl font-semibold ${isToday ? 'text-brand-800 night:text-white' : ''}`}>{fmt(d, { day: 'numeric' })}</span>
                </button>
                <div className="space-y-1.5">
                  {dayOcc.map((o) => (
                    <EventChip key={o.key} o={o} day={d} members={members} tz={tz} onOpen={open} />
                  ))}
                </div>
              </div>
            )
          })}
        </section>
      )}

      {view === 'month' && (
        <section aria-label="Month">
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold uppercase text-slate-500">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {monthGrid(anchor).map((d) => {
              const dayOcc = onDay(occurrences, d, tz)
              const inMonth = d.slice(0, 7) === anchor.slice(0, 7)
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => openDay(d)}
                  aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${dayOcc.length} event${dayOcc.length === 1 ? '' : 's'}`}
                  className={`flex min-h-16 flex-col items-stretch rounded-lg p-1 text-left md:min-h-24 ${d === today ? 'ring-2 ring-brand-600' : ''} ${inMonth ? 'bg-surface night:bg-slate-900' : 'bg-slate-100 text-slate-400 night:bg-slate-950'}`}
                >
                  <span className="px-1 text-sm font-semibold">{fmt(d, { day: 'numeric' })}</span>
                  <span className="hidden space-y-0.5 md:block">
                    {dayOcc.slice(0, 3).map((o) => (
                      <span key={o.key} className="flex items-center gap-1 truncate text-xs">
                        <MemberDot colour={colourFor(o, members)} size="h-2 w-2" />
                        <span className="truncate">{o.event.title}</span>
                      </span>
                    ))}
                    {dayOcc.length > 3 && <span className="block text-xs text-slate-500">+{dayOcc.length - 3} more</span>}
                  </span>
                  <span className="flex flex-wrap gap-0.5 px-1 md:hidden">
                    {dayOcc.slice(0, 4).map((o) => (
                      <MemberDot key={o.key} colour={colourFor(o, members)} size="h-1.5 w-1.5" />
                    ))}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
