import { fetchAll, useLiveQuery } from '../../hooks/useLiveQuery'
import { supabase } from '../../lib/supabase'
import type { CalendarEvent } from '../../lib/types'

/** All household events (a family calendar is small enough to load whole), kept live. */
export function useEvents(householdId: string | null | undefined) {
  return useLiveQuery<CalendarEvent[]>(
    'events',
    householdId,
    ['events', 'event_members'],
    async () => {
      if (!supabase || !householdId) return []
      const client = supabase
      type Row = Omit<CalendarEvent, 'member_ids'> & { event_members: { member_id: string }[] }
      const rows = await fetchAll<Row>((from, to) =>
        client
          .from('events')
          .select('id, title, notes, location, all_day, starts_at, ends_at, rrule, exdates, countdown, reminder_minutes, read_only, event_members(member_id)')
          .eq('household_id', householdId)
          .order('starts_at')
          .order('id')
          .range(from, to),
      )
      return rows.map(({ event_members, ...e }) => ({ ...e, exdates: e.exdates ?? [], member_ids: event_members.map((m) => m.member_id) }))
    },
    [],
  )
}
