// Converts events between Google Calendar's format and Family Hub's. Pure functions, shared
// by the google-calendar Edge Function and unit tests.
import { normaliseRRule } from './recurrence.ts'
import { dateIn, timeIn, zonedToUtc } from './zoned.ts'

export interface GoogleTime {
  date?: string
  dateTime?: string
  timeZone?: string
}

export interface GoogleEvent {
  id: string
  status?: string
  etag?: string
  updated?: string
  summary?: string
  description?: string
  location?: string
  start?: GoogleTime
  end?: GoogleTime
  recurrence?: string[]
  recurringEventId?: string
  originalStartTime?: GoogleTime
  extendedProperties?: { private?: Record<string, string> }
}

export interface LocalEvent {
  id: string
  title: string
  notes: string | null
  location: string | null
  all_day: boolean
  starts_at: string
  ends_at: string
  rrule: string | null
  exdates: string[]
}

export interface LocalFields extends Omit<LocalEvent, 'id'> {
  /** True when Google's repeat rule can't be shown exactly; the app shows it but won't edit it. */
  read_only: boolean
}

export type FromGoogle =
  | { kind: 'cancelled'; googleId: string; recurringEventId?: string; originalDate?: string }
  | {
      kind: 'event' | 'exception'
      googleId: string
      recurringEventId?: string
      /** For an exception: the date of the occurrence it replaces. */
      originalDate?: string
      fields: LocalFields
      /** Family member ids stored on the event by Family Hub; null when Google has none (keep what we have). */
      memberIds: string[] | null
    }

const clip = (s: string | undefined | null, max: number): string | null => {
  const t = (s ?? '').trim()
  return t ? t.slice(0, max) : null
}

function instant(t: GoogleTime | undefined, tz: string): Date | null {
  if (t?.dateTime) return new Date(t.dateTime)
  if (t?.date) return zonedToUtc(t.date, '00:00', tz)
  return null
}

/** The household-local date of an occurrence time (originalStartTime, EXDATE values…). */
export function localDateOf(t: GoogleTime | undefined, tz: string): string | undefined {
  if (!t) return undefined
  if (t.date) return t.date
  if (t.dateTime) return dateIn(new Date(t.dateTime), tz)
  return undefined
}

/** Reads RRULE/EXDATE lines. Anything we can't represent exactly (RDATE, odd rules) marks it unsupported. */
export function parseRecurrence(lines: string[] | undefined, startDate: string, tz: string): { rrule: string | null; exdates: string[]; supported: boolean } {
  let rrule: string | null = null
  const exdates = new Set<string>()
  let supported = true
  for (const raw of lines ?? []) {
    const line = raw.trim()
    const colon = line.indexOf(':')
    if (colon < 0) continue
    const head = line.slice(0, colon).toUpperCase()
    const value = line.slice(colon + 1)
    if (head === 'RRULE') {
      rrule = normaliseRRule(value, startDate)
      if (!rrule) supported = false
    } else if (head.startsWith('EXDATE')) {
      for (const v of value.split(',')) {
        const m = v.trim().match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/)
        if (!m) continue
        const date = `${m[1]}-${m[2]}-${m[3]}`
        exdates.add(m[7] ? dateIn(new Date(`${date}T${m[4]}:${m[5]}:${m[6]}Z`), tz) : date)
      }
    } else {
      supported = false // RDATE or anything else
    }
  }
  return { rrule, exdates: [...exdates].sort(), supported }
}

export function fromGoogle(ev: GoogleEvent, tz: string, validMemberIds: Set<string>): FromGoogle {
  const originalDate = localDateOf(ev.originalStartTime, tz)
  if (ev.status === 'cancelled') return { kind: 'cancelled', googleId: ev.id, recurringEventId: ev.recurringEventId, originalDate }

  const start = instant(ev.start, tz)
  let end = instant(ev.end, tz)
  const allDay = Boolean(ev.start?.date)
  if (!start) return { kind: 'cancelled', googleId: ev.id } // malformed: treat as gone
  if (!end || end < start) end = allDay ? zonedToUtc(dateIn(new Date(start.getTime() + 36e5 * 26), tz), '00:00', tz) : start
  const startDate = allDay ? (ev.start?.date as string) : dateIn(start, tz)

  const rec = ev.recurringEventId ? { rrule: null, exdates: [], supported: true } : parseRecurrence(ev.recurrence, startDate, tz)
  const stored = ev.extendedProperties?.private?.fhMembers
  const memberIds = stored === undefined ? null : stored.split(',').filter((id) => validMemberIds.has(id))

  return {
    kind: ev.recurringEventId ? 'exception' : 'event',
    googleId: ev.id,
    recurringEventId: ev.recurringEventId,
    originalDate,
    memberIds,
    fields: {
      title: clip(ev.summary, 120) ?? '(No title)',
      notes: clip(ev.description, 2000),
      location: clip(ev.location, 200),
      all_day: allDay,
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      // An unsupported repeat shows as its first occurrence only, marked read-only.
      rrule: rec.supported ? rec.rrule : null,
      exdates: rec.supported ? rec.exdates : [],
      read_only: !rec.supported,
    },
  }
}

const compact = (date: string) => date.replace(/-/g, '')

/** The fields Family Hub owns on a Google event, for insert or PATCH. */
export function toGoogle(ev: LocalEvent, memberIds: string[], tz: string, isException = false): Record<string, unknown> {
  const start = new Date(ev.starts_at)
  const end = new Date(ev.ends_at)
  const body: Record<string, unknown> = {
    summary: ev.title,
    description: ev.notes ?? '',
    location: ev.location ?? '',
    start: ev.all_day ? { date: dateIn(start, tz), dateTime: null } : { dateTime: start.toISOString(), timeZone: tz, date: null },
    end: ev.all_day ? { date: dateIn(end, tz), dateTime: null } : { dateTime: end.toISOString(), timeZone: tz, date: null },
    extendedProperties: { private: { fhId: ev.id, fhMembers: memberIds.join(',') } },
  }
  if (!isException) {
    const lines: string[] = []
    if (ev.rrule && ev.rrule !== 'ONCE') {
      lines.push(`RRULE:${ev.rrule}`)
      const time = ev.all_day ? '' : timeIn(start, tz).replace(':', '') + '00'
      for (const d of ev.exdates) lines.push(ev.all_day ? `EXDATE;VALUE=DATE:${compact(d)}` : `EXDATE;TZID=${tz}:${compact(d)}T${time}`)
    }
    body.recurrence = lines
  }
  return body
}
