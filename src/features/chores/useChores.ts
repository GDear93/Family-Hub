import { unwrap, useLiveQuery } from '../../hooks/useLiveQuery'
import { occursOn } from '../../lib/recurrence'
import { supabase } from '../../lib/supabase'
import type { Chore, ChoreCompletion } from '../../lib/types'

export interface ChoresData {
  chores: Chore[]
  completions: ChoreCompletion[]
}

/** Chores with their assignees, and completions for `date`, kept live. */
export function useChores(householdId: string | null | undefined, date: string) {
  return useLiveQuery<ChoresData>(
    `chores:${date}`,
    householdId,
    ['chores', 'chore_assignees', 'chore_completions'],
    async () => {
      if (!supabase || !householdId) return { chores: [], completions: [] }
      const [chores, completions] = await Promise.all([
        supabase.from('chores').select('id, title, rrule, start_date, chore_assignees(member_id)').eq('household_id', householdId).order('created_at'),
        supabase.from('chore_completions').select('id, chore_id, due_date, completed_by').eq('household_id', householdId).eq('due_date', date),
      ])
      type Row = Omit<Chore, 'assignee_ids'> & { chore_assignees: { member_id: string }[] }
      return {
        chores: (unwrap(chores) as Row[]).map(({ chore_assignees, ...c }) => ({ ...c, assignee_ids: chore_assignees.map((a) => a.member_id) })),
        completions: unwrap(completions) as ChoreCompletion[],
      }
    },
    { chores: [], completions: [] },
  )
}

export function choresDueOn(chores: Chore[], date: string): Chore[] {
  return chores.filter((c) => occursOn(c.rrule, c.start_date, date))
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
