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
  const results = await Promise.all(EXPORT_TABLES.map((t) => client.from(t).select('*').eq('household_id', householdId)))
  results.forEach((r, i) => {
    if (r.error) throw new Error(`${EXPORT_TABLES[i]}: ${r.error.message}`)
    out[EXPORT_TABLES[i]] = r.data
  })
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
