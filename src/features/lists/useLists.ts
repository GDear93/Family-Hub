import { unwrap, useLiveQuery } from '../../hooks/useLiveQuery'
import { supabase } from '../../lib/supabase'
import type { List, ListItem } from '../../lib/types'

export interface ListsData {
  lists: List[]
  items: ListItem[]
}

/** All lists and their items for the household, kept live. */
export function useLists(householdId: string | null | undefined) {
  return useLiveQuery<ListsData>(
    'lists',
    householdId,
    ['lists', 'list_items'],
    async () => {
      if (!supabase || !householdId) return { lists: [], items: [] }
      const [lists, items] = await Promise.all([
        supabase.from('lists').select('id, name, kind, sort').eq('household_id', householdId).order('sort').order('created_at'),
        supabase.from('list_items').select('id, list_id, text, done, done_at, assignee_id, created_at').eq('household_id', householdId).order('created_at'),
      ])
      return { lists: unwrap(lists) as List[], items: unwrap(items) as ListItem[] }
    },
    { lists: [], items: [] },
  )
}
