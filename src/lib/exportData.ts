import { fetchAll } from '../hooks/useLiveQuery'
import { supabase } from './supabase'

/** Household tables included in an export (everything a family has put into the app). */
export const EXPORT_TABLES = [
  'members',
  'lists',
  'list_items',
  'chores',
  'chore_assignees',
  'chore_completions',
  'events',
  'event_members',
  'recipes',
  'recipe_ingredients',
  'meal_plan',
  'notification_settings',
] as const

/** Tables without an `id` column, and what to order them by instead. */
const ORDER_BY: Partial<Record<(typeof EXPORT_TABLES)[number], string[]>> = {
  chore_assignees: ['chore_id', 'member_id'],
  event_members: ['event_id', 'member_id'],
  notification_settings: ['member_id'],
}

export interface HouseholdExport {
  exported_at: string
  household: Record<string, unknown> | null
  [table: string]: unknown
}

/**
 * Everything stored for a household, as one JSON document (UK GDPR data portability).
 * Row-level security already limits each query to this household. Left out: invite codes,
 * phone notification keys and Google sign-in tokens, which are secrets, not the family's data.
 */
export async function exportHousehold(householdId: string, now = new Date()): Promise<HouseholdExport> {
  if (!supabase) throw new Error('Not connected')
  const client = supabase
  const household = await client.from('households').select('*').eq('id', householdId).maybeSingle()
  if (household.error) throw new Error(household.error.message)
  const out: HouseholdExport = { exported_at: now.toISOString(), household: household.data as Record<string, unknown> | null }
  await Promise.all(
    EXPORT_TABLES.map(async (t) => {
      try {
        out[t] = await fetchAll((from, to) => {
          let query = client.from(t).select('*').eq('household_id', householdId)
          for (const column of ORDER_BY[t] ?? ['id']) query = query.order(column)
          return query.range(from, to)
        })
      } catch (e) {
        throw new Error(`${t}: ${e instanceof Error ? e.message : String(e)}`, { cause: e })
      }
    }),
  )
  return out
}

/** Saves the export: the share sheet on iPhone/iPad where supported, otherwise a download. */
export async function saveExport(data: HouseholdExport, filename: string): Promise<void> {
  const text = JSON.stringify(data, null, 2)
  const file = new File([text], filename, { type: 'application/json' })
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], title: filename })
      return
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
