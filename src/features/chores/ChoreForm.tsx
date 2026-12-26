import { useState, type FormEvent } from 'react'
import { Button, ErrorText, MemberDot, TextField } from '../../components/ui'
import { describeRepeat, parseRRule, toRRule, WEEKDAYS, type Repeat, type Weekday } from '../../lib/recurrence'
import { friendlyError, supabase } from '../../lib/supabase'
import type { Chore, Member } from '../../lib/types'
import { nextMonthDay, ordinal, type MonthDay } from './monthDay'
import { fortnightOptions, matchingOption } from './fortnight'
import { fmt } from '../calendar/dates'

const DAY_LABELS: Record<Weekday, string> = { MO: 'Mon', TU: 'Tue', WE: 'Wed', TH: 'Thu', FR: 'Fri', SA: 'Sat', SU: 'Sun' }
type Mode = 'daily' | 'days' | 'every' | 'monthly' | 'once'
function initialMode(r: Repeat): Mode {
  if (r.kind === 'once') return 'once'
  if (r.kind === 'weekly') return 'days'
  if (r.kind === 'monthly') return 'monthly'
  return r.interval > 1 ? 'every' : 'daily'
}

const chip = (on: boolean) =>
  `min-h-11 rounded-full px-4 text-base font-medium ${on ? 'bg-brand-800 text-white' : 'bg-surface text-slate-700 ring-1 ring-slate-300 night:bg-slate-900 night:text-slate-300 night:ring-slate-700'}`

/** Add or edit a chore: what, who, and how often. */
export function ChoreForm({ householdId, members, today, chore, onDone }: { householdId: string; members: Member[]; today: string; chore?: Chore; onDone: () => void }) {
  const start = parseRRule(chore?.rrule ?? 'FREQ=DAILY')
  const [title, setTitle] = useState(chore?.title ?? '')
  const [who, setWho] = useState<string[]>(chore?.assignee_ids ?? [])
  const [mode, setMode] = useState<Mode>(initialMode(start))
  const [days, setDays] = useState<Weekday[]>(start.kind === 'weekly' ? start.days : [])
  const [interval, setInterval] = useState(start.kind !== 'once' && start.interval > 1 ? start.interval : 2)
  const startDay = chore ? Number(chore.start_date.slice(8)) : 1
  const [monthDay, setMonthDay] = useState<MonthDay>(start.kind === 'monthly' && start.lastDay ? 'last' : start.kind === 'monthly' ? Math.min(startDay, 28) : Math.min(Number(today.slice(8)), 28))
  const [months, setMonths] = useState(start.kind === 'monthly' ? start.interval : 1)
  const [weeks, setWeeks] = useState<1 | 2>(start.kind === 'weekly' && start.interval === 2 ? 2 : 1)
  const [fortnightPick, setFortnightPick] = useState<0 | 1 | null>(null)
  const [onceDate, setOnceDate] = useState(chore && start.kind === 'once' ? chore.start_date : today)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const repeat: Repeat =
    mode === 'once' ? { kind: 'once' }
    : mode === 'days' ? { kind: 'weekly', interval: weeks, days }
    : mode === 'monthly' ? { kind: 'monthly', interval: months, ...(monthDay === 'last' ? { lastDay: true } : {}) }
    : { kind: 'daily', interval: mode === 'every' ? interval : 1 }
  const rrule = toRRule(repeat)
  // Keep the original start date when editing so "every 2 days" doesn't shift; one-offs use their date.
  // Monthly chores start on the next chosen day (the day itself is held in the start date).
  const keepStart = chore && chore.rrule === rrule && (mode !== 'monthly' || monthDay === 'last' || Number(chore.start_date.slice(8)) === monthDay)
  // Every other week: which week it starts on decides the whole schedule (bin weeks!), so it's chosen.
  const options = mode === 'days' && weeks === 2 ? fortnightOptions(today, days) : null
  const pick = fortnightPick ?? (options && chore && chore.rrule === rrule ? matchingOption(options, chore.rrule, chore.start_date) : 0)
  const startDate = mode === 'once' ? onceDate : options ? options[pick].start : keepStart ? chore.start_date : mode === 'monthly' ? nextMonthDay(today, monthDay) : today
  const valid = title.trim().length > 0 && (mode !== 'days' || days.length > 0) && (mode !== 'every' || (interval >= 2 && interval <= 60))

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !valid) return
    setBusy(true)
    setError(null)
    try {
      let id = chore?.id
      if (id) {
        const { error } = await supabase.from('chores').update({ title: title.trim(), rrule, start_date: startDate }).eq('id', id)
        if (error) throw error
        const { error: delError } = await supabase.from('chore_assignees').delete().eq('chore_id', id)
        if (delError) throw delError
      } else {
        const { data, error } = await supabase.from('chores').insert({ household_id: householdId, title: title.trim(), rrule, start_date: startDate }).select('id').single()
        if (error) throw error
        id = (data as { id: string }).id
      }
      if (who.length) {
        const { error } = await supabase.from('chore_assignees').insert(who.map((member_id) => ({ household_id: householdId, chore_id: id, member_id })))
        if (error) throw error
      }
      onDone()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-5">
      <TextField id="chore-title" label="Chore" placeholder="e.g. Put the bins out" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} required autoFocus />

      <fieldset>
        <legend className="text-sm font-medium text-slate-700 night:text-slate-300">Who does it?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {members.map((m) => {
            const on = who.includes(m.id)
            return (
              <button key={m.id} type="button" aria-pressed={on} className={`${chip(on)} flex items-center gap-2`} onClick={() => setWho((w) => (on ? w.filter((x) => x !== m.id) : [...w, m.id]))}>
                <MemberDot colour={m.colour} />
                {m.display_name}
              </button>
            )
          })}
        </div>
        <p className="mt-1 text-sm text-slate-500">{who.length === 0 ? 'Nobody picked: anyone can do it.' : 'Anyone picked can tick it off.'}</p>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium text-slate-700 night:text-slate-300">How often?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {([['daily', 'Every day'], ['days', 'Certain days'], ['every', 'Every few days'], ['monthly', 'Monthly'], ['once', 'Once']] as [Mode, string][]).map(([m, label]) => (
            <button key={m} type="button" aria-pressed={mode === m} className={chip(mode === m)} onClick={() => setMode(m)}>
              {label}
            </button>
          ))}
        </div>

        {mode === 'days' && (
          <div className="mt-3 flex flex-wrap gap-2" aria-label="Days">
            {WEEKDAYS.map((d) => {
              const on = days.includes(d)
              return (
                <button key={d} type="button" aria-pressed={on} className={`${chip(on)} w-16 px-0`} onClick={() => setDays((x) => (on ? x.filter((y) => y !== d) : [...x, d]))}>
                  {DAY_LABELS[d]}
                </button>
              )
            })}
          </div>
        )}
        {mode === 'days' && (
          <div className="mt-3 flex flex-wrap gap-2" aria-label="How many weeks">
            {([[1, 'Every week'], [2, 'Every other week']] as [1 | 2, string][]).map(([n, label]) => (
              <button key={n} type="button" aria-pressed={weeks === n} className={chip(weeks === n)} onClick={() => setWeeks(n)}>
                {label}
              </button>
            ))}
          </div>
        )}
        {options && (
          <div className="mt-3" role="group" aria-label="Next one">
            <p className="mb-2 text-sm text-slate-600 night:text-slate-400">Which week is the next one?</p>
            <div className="flex flex-wrap gap-2">
              {options.map((o, i) => (
                <button key={o.start} type="button" aria-pressed={pick === i} className={chip(pick === i)} onClick={() => setFortnightPick(i as 0 | 1)}>
                  {fmt(o.first, { weekday: 'short', day: 'numeric', month: 'short' })}
                </button>
              ))}
            </div>
          </div>
        )}
        {mode === 'every' && (
          <div className="mt-3 flex items-center gap-3">
            <span>Every</span>
            <input aria-label="Number of days" type="number" inputMode="numeric" min={2} max={60} value={interval} onChange={(e) => setInterval(Number(e.target.value))} className="min-h-11 w-20 rounded-control border border-slate-300 bg-surface px-3 text-center text-base night:border-slate-700 night:bg-slate-900" />
            <span>days, starting today</span>
          </div>
        )}
        {mode === 'monthly' && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span>On the</span>
            <select aria-label="Day of the month" value={String(monthDay)} onChange={(e) => setMonthDay(e.target.value === 'last' ? 'last' : Number(e.target.value))} className="min-h-11 rounded-control border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900">
              {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {ordinal(d)}
                </option>
              ))}
              <option value="last">last day</option>
            </select>
            <select aria-label="How many months" value={months} onChange={(e) => setMonths(Number(e.target.value))} className="min-h-11 rounded-control border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900">
              {[1, 2, 3, 6, 12].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'of every month' : `every ${n} months`}
                </option>
              ))}
            </select>
          </div>
        )}
        {mode === 'once' && <TextField id="chore-date" label="On" type="date" className="mt-3 max-w-xs" value={onceDate} min={today} onChange={(e) => setOnceDate(e.target.value)} required />}
        {valid && <p className="mt-2 text-sm text-slate-500">{describeRepeat(rrule, startDate)}</p>}
      </fieldset>

      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !valid}>
          {busy ? 'Saving…' : chore ? 'Save chore' : 'Add chore'}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
