import { useState, type FormEvent } from 'react'
import { Button, ErrorText, MemberDot, TextField } from '../../components/ui'
import { addDays, dayNumber } from '../../lib/recurrence'
import { nudgeGoogleSync } from '../../lib/googleSync'
import { choiceFor, customLabel, REPEAT_LABELS, rruleFor, type RepeatChoice } from './repeat'
import { friendlyError, supabase } from '../../lib/supabase'
import type { CalendarEvent, Member } from '../../lib/types'
import { dateIn, timeIn, zonedToUtc } from '../../lib/zoned'
import { APP_NAME } from '../../lib/brand'

function roundedNextHour(now: Date, tz: string): string {
  const t = timeIn(new Date(now.getTime() + 3_600_000), tz)
  return `${t.slice(0, 2)}:00`
}

const chip = (on: boolean) =>
  `min-h-11 rounded-full px-4 text-base font-medium ${on ? 'bg-brand-800 text-white' : 'bg-surface text-slate-700 ring-1 ring-slate-300 night:bg-slate-900 night:text-slate-300 night:ring-slate-700'}`

const REMINDERS: [string, string][] = [
  ['', 'None'],
  ['0', 'When it starts'],
  ['5', '5 minutes before'],
  ['10', '10 minutes before'],
  ['15', '15 minutes before'],
  ['30', '30 minutes before'],
  ['60', '1 hour before'],
  ['120', '2 hours before'],
  ['1440', '1 day before'],
]
const ALL_DAY_REMINDERS: [string, string][] = [
  ['', 'None'],
  ['0', 'On the day (08:00)'],
  ['1440', 'The day before (18:00)'],
]

/** Add or edit an event. Editing a repeating event changes every repeat. */
export function EventForm({ householdId, members, tz, defaultDate, event, occurrenceDate, onDone }: {
  householdId: string
  members: Member[]
  tz: string
  defaultDate: string
  event?: CalendarEvent
  /** The occurrence that was tapped, for "delete just this one". */
  occurrenceDate?: string
  onDone: () => void
}) {
  const start = event ? new Date(event.starts_at) : null
  const end = event ? new Date(event.ends_at) : null
  const [initialStartTime] = useState(() => (start ? timeIn(start, tz) : roundedNextHour(new Date(), tz)))
  const [title, setTitle] = useState(event?.title ?? '')
  const [allDay, setAllDay] = useState(event?.all_day ?? false)
  const [countdown, setCountdown] = useState(event?.countdown ?? false)
  const [reminder, setReminder] = useState<string>(event?.reminder_minutes != null ? String(event.reminder_minutes) : '')
  const [date, setDate] = useState(start ? dateIn(start, tz) : defaultDate)
  const [startTime, setStartTime] = useState(initialStartTime)
  const [endTime, setEndTime] = useState(end && !event?.all_day ? timeIn(end, tz) : `${String((Number(initialStartTime.slice(0, 2)) + 1) % 24).padStart(2, '0')}:00`)
  const [endDate, setEndDate] = useState(end && start ? (event?.all_day ? addDays(dateIn(end, tz), -1) : dateIn(end, tz)) : defaultDate)
  const [who, setWho] = useState<string[]>(event?.member_ids ?? [])
  const initialDate = start ? dateIn(start, tz) : defaultDate
  const initialChoice = choiceFor(event?.rrule ?? null, initialDate)
  const [repeat, setRepeat] = useState<RepeatChoice>(initialChoice)
  const [location, setLocation] = useState(event?.location ?? '')
  const [notes, setNotes] = useState(event?.notes ?? '')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<'one' | 'all' | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Timed events: end on the same day unless the end time is earlier (then it runs past midnight).
  const startsAt = allDay ? zonedToUtc(date, '00:00', tz) : zonedToUtc(date, startTime, tz)
  const endsAt = allDay
    ? zonedToUtc(addDays(dayNumber(endDate) >= dayNumber(date) ? endDate : date, 1), '00:00', tz)
    : zonedToUtc(endTime < startTime ? addDays(date, 1) : date, endTime, tz)
  const valid = title.trim().length > 0 && date !== '' && (allDay || (startTime !== '' && endTime !== ''))

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !valid) return
    setBusy(true)
    setError(null)
    const fields = {
      title: title.trim(),
      all_day: allDay,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      // A custom rule (made in Google Calendar) is kept exactly as it is.
      rrule: repeat === 'custom' ? (event?.rrule ?? null) : rruleFor(repeat, date),
      location: location.trim() || null,
      notes: notes.trim() || null,
      countdown,
      reminder_minutes: reminder === '' ? null : Number(reminder),
    }
    try {
      let id = event?.id
      if (id) {
        const { error } = await supabase.from('events').update(fields).eq('id', id)
        if (error) throw error
        const { error: delError } = await supabase.from('event_members').delete().eq('event_id', id)
        if (delError) throw delError
      } else {
        const { data, error } = await supabase.from('events').insert({ household_id: householdId, ...fields }).select('id').single()
        if (error) throw error
        id = (data as { id: string }).id
      }
      if (who.length) {
        const { error } = await supabase.from('event_members').insert(who.map((member_id) => ({ household_id: householdId, event_id: id, member_id })))
        if (error) throw error
      }
      nudgeGoogleSync(householdId)
      onDone()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  async function remove(which: 'one' | 'all') {
    if (!supabase || !event) return
    if (confirm !== which) {
      setConfirm(which)
      return
    }
    setBusy(true)
    const { error } =
      which === 'one' && occurrenceDate
        ? await supabase.from('events').update({ exdates: [...event.exdates, occurrenceDate] }).eq('id', event.id)
        : await supabase.from('events').delete().eq('id', event.id)
    setBusy(false)
    if (error) setError(friendlyError(error))
    else {
      nudgeGoogleSync(householdId)
      onDone()
    }
  }

  return (
    <form onSubmit={save} className="space-y-5">
      {event?.read_only && (
        <p className="rounded-control bg-amber-50 p-3 text-amber-900 night:bg-amber-950 night:text-amber-200">
          This event repeats in a way only Google Calendar can show, so {APP_NAME} shows its first date only. Change it in Google Calendar or the iPhone Calendar app. You can still set its phone reminder or countdown here.
        </p>
      )}
      <TextField id="event-title" label="What" placeholder="e.g. Swimming lesson" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} required autoFocus />

      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="h-6 w-6" checked={allDay} onChange={(e) => { setAllDay(e.target.checked); if (e.target.checked && !['', '0', '1440'].includes(reminder)) setReminder('0') }} />
        <span className="text-base">All day</span>
      </label>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="h-6 w-6" checked={countdown} onChange={(e) => setCountdown(e.target.checked)} />
        <span className="text-base">Count down to this on the Today screen</span>
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        <TextField id="event-date" label={allDay ? 'From' : 'Date'} type="date" value={date} onChange={(e) => { setDate(e.target.value); if (dayNumber(endDate) < dayNumber(e.target.value)) setEndDate(e.target.value) }} required />
        {allDay ? (
          <TextField id="event-end-date" label="To" type="date" value={endDate} min={date} onChange={(e) => setEndDate(e.target.value)} required />
        ) : (
          <>
            <TextField id="event-start" label="Starts" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
            <TextField id="event-end" label="Ends" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required hint={endTime < startTime ? 'Ends the next day' : undefined} />
          </>
        )}
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-slate-700 night:text-slate-300">Who's it for?</legend>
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
        <p className="mt-1 text-sm text-slate-500">{who.length === 0 ? 'Nobody picked: shown as a family event.' : 'Shown in their colour.'}</p>
      </fieldset>

      <div>
        <label htmlFor="event-repeat" className="block text-sm font-medium text-slate-700 night:text-slate-300">
          Repeat
        </label>
        <select id="event-repeat" className="mt-1 min-h-11 w-full rounded-control border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900" value={repeat} onChange={(e) => setRepeat(e.target.value as RepeatChoice)}>
          {(Object.keys(REPEAT_LABELS) as RepeatChoice[]).filter((c) => c !== 'custom' || initialChoice === 'custom').map((c) => (
            <option key={c} value={c}>
              {c === 'custom' && event?.rrule ? customLabel(event.rrule, initialDate) : REPEAT_LABELS[c]}
            </option>
          ))}
        </select>
        {event?.rrule && <p className="mt-1 text-sm text-slate-500">Changes here apply to every repeat.</p>}
      </div>

      <div>
        <label htmlFor="event-reminder" className="block text-sm font-medium text-slate-700 night:text-slate-300">
          Phone reminder
        </label>
        <select id="event-reminder" className="mt-1 min-h-11 w-full rounded-control border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900" value={reminder} onChange={(e) => setReminder(e.target.value)}>
          {(allDay ? ALL_DAY_REMINDERS : REMINDERS).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
        {reminder !== '' && <p className="mt-1 text-sm text-slate-500">Goes to the people on this event (everyone if nobody is picked) who have notifications on.</p>}
      </div>

      <TextField id="event-location" label="Where (optional)" value={location} maxLength={200} onChange={(e) => setLocation(e.target.value)} />
      <div>
        <label htmlFor="event-notes" className="block text-sm font-medium text-slate-700 night:text-slate-300">
          Notes (optional)
        </label>
        <textarea id="event-notes" rows={3} maxLength={2000} className="mt-1 block w-full rounded-control border border-slate-300 bg-surface px-3 py-2 text-base night:border-slate-700 night:bg-slate-900" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || !valid}>
          {busy ? 'Saving…' : event ? 'Save event' : 'Add event'}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        {event && event.rrule && occurrenceDate && (
          <Button variant="danger" className="sm:ml-auto" onClick={() => void remove('one')} disabled={busy}>
            {confirm === 'one' ? 'Tap to delete this one' : 'Delete this one'}
          </Button>
        )}
        {event && (
          <Button variant="danger" className={event.rrule && occurrenceDate ? '' : 'sm:ml-auto'} onClick={() => void remove('all')} disabled={busy}>
            {confirm === 'all' ? 'Tap to confirm' : event.rrule ? 'Delete all repeats' : 'Delete'}
          </Button>
        )}
      </div>
    </form>
  )
}
