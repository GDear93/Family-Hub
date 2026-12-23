import { unwrap, useLiveQuery } from '../../hooks/useLiveQuery'
import { addDays, occursOn } from '../../lib/recurrence'
import { supabase } from '../../lib/supabase'
import type { Chore, ChoreCompletion } from '../../lib/types'

export interface ChoresData {
  chores: Chore[]
  completions: ChoreCompletion[]
}

/** Chores with their assignees, and completions for `date` and for any missed earlier occurrences, kept live. */
export function useChores(householdId: string | null | undefined, date: string) {
  return useLiveQuery<ChoresData>(
    `chores:${date}`,
    householdId,
    ['chores', 'chore_assignees', 'chore_completions'],
    async () => {
      if (!supabase || !householdId) return { chores: [], completions: [] }
      const rows = await supabase.from('chores').select('id, title, rrule, start_date, chore_assignees(member_id)').eq('household_id', householdId).order('created_at')
      type Row = Omit<Chore, 'assignee_ids'> & { chore_assignees: { member_id: string }[] }
      const chores = (unwrap(rows) as Row[]).map(({ chore_assignees, ...c }) => ({ ...c, assignee_ids: chore_assignees.map((a) => a.member_id) }))
      // Completions for today, plus each chore's last missed date (so we know if it's still overdue).
      const dates = [...new Set([date, ...missedDates(chores, date).map((m) => m.dueDate)])]
      const completions = await supabase.from('chore_completions').select('id, chore_id, due_date, completed_by').eq('household_id', householdId).in('due_date', dates)
      return { chores, completions: unwrap(completions) as ChoreCompletion[] }
    },
    { chores: [], completions: [] },
  )
}

export function choresDueOn(chores: Chore[], date: string): Chore[] {
  return chores.filter((c) => occursOn(c.rrule, c.start_date, date))
}

/** How far back a missed chore can carry over from (covers yearly chores). */
const LOOKBACK_DAYS = 366

/** The most recent date before `date` the chore fell on, or null. */
export function lastOccurrenceBefore(chore: Chore, date: string): string | null {
  for (let i = 1, d = addDays(date, -1); i <= LOOKBACK_DAYS; i++, d = addDays(d, -1)) {
    if (d < chore.start_date) return null
    if (occursOn(chore.rrule, chore.start_date, d)) return d
  }
  return null
}

export interface MissedChore {
  chore: Chore
  /** The date it was due. */
  dueDate: string
}

/**
 * For chores not due on `date`, their last occurrence before it. A chore only carries over until
 * its next occurrence: a daily chore never shows as overdue, a Monday chore can until next Monday.
 */
export function missedDates(chores: Chore[], date: string): MissedChore[] {
  return chores.flatMap((chore) => {
    if (occursOn(chore.rrule, chore.start_date, date)) return []
    const dueDate = lastOccurrenceBefore(chore, date)
    return dueDate ? [{ chore, dueDate }] : []
  })
}

/** Missed chores that nobody ticked off. */
export function overdueChores(chores: Chore[], completions: ChoreCompletion[], date: string): MissedChore[] {
  return missedDates(chores, date).filter((m) => !completions.some((c) => c.chore_id === m.chore.id && c.due_date === m.dueDate))
}

export interface ChoreGroup {
  /** Member id, or null for chores nobody is assigned to. */
  memberId: string | null
  chores: Chore[]
}

/**
 * Groups chores by person, in household member order. A chore shared by two people
 * appears under both; unassigned chores go in a final "Anyone" group.
 */
export function groupByMember(chores: Chore[], memberOrder: string[]): ChoreGroup[] {
  const groups: ChoreGroup[] = memberOrder.map((memberId) => ({ memberId, chores: chores.filter((c) => c.assignee_ids.includes(memberId)) })).filter((g) => g.chores.length > 0)
  const anyone = chores.filter((c) => c.assignee_ids.length === 0 || !c.assignee_ids.some((id) => memberOrder.includes(id)))
  if (anyone.length) groups.push({ memberId: null, chores: anyone })
  return groups
}

export async function setChoreDone(householdId: string, chore: Chore, date: string, done: boolean, byMemberId: string | null) {
  if (!supabase) return
  if (done) {
    const completedBy = chore.assignee_ids.length === 1 ? chore.assignee_ids[0] : byMemberId
    const { error } = await supabase.from('chore_completions').upsert({ household_id: householdId, chore_id: chore.id, due_date: date, completed_by: completedBy }, { onConflict: 'chore_id,due_date', ignoreDuplicates: true })
    if (error) throw new Error(error.message)
  } else {
    const { error } = await supabase.from('chore_completions').delete().eq('chore_id', chore.id).eq('due_date', date)
    if (error) throw new Error(error.message)
  }
}
