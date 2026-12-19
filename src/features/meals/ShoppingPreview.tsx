import { useState } from 'react'
import { Button, ErrorText, TickButton } from '../../components/ui'
import { friendlyError, supabase } from '../../lib/supabase'
import type { ShoppingSuggestion } from './shopping'

/** Review the week's ingredients, untick what you have, add the rest to Shopping. */
export function ShoppingPreview({ householdId, shoppingListId, suggestions, onDone }: { householdId: string; shoppingListId: string | null; suggestions: ShoppingSuggestion[]; onDone: (added: number) => void }) {
  const [chosen, setChosen] = useState<boolean[]>(() => suggestions.map((s) => !s.alreadyListed))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const count = chosen.filter(Boolean).length

  async function add() {
    if (!supabase || !shoppingListId) return
    setBusy(true)
    setError(null)
    const rows = suggestions.filter((_, i) => chosen[i]).map((s) => ({ household_id: householdId, list_id: shoppingListId, text: s.text.slice(0, 200) }))
    const { error } = rows.length ? await supabase.from('list_items').insert(rows) : { error: null }
    setBusy(false)
    if (error) setError(friendlyError(error))
    else onDone(rows.length)
  }

  if (suggestions.length === 0) {
    return (
      <div className="space-y-3">
        <p className="text-slate-600 night:text-slate-400">No recipe ingredients this week. Plan some saved recipes first; typed-in meals like “Pizza night” don’t have ingredients.</p>
        <Button variant="secondary" onClick={() => onDone(0)}>
          Close
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-slate-600 night:text-slate-400">Untick anything you already have.</p>
      <ul>
        {suggestions.map((s, i) => (
          <li key={s.text} className="flex items-center gap-1">
            <TickButton checked={chosen[i]} onToggle={() => setChosen((c) => c.map((v, j) => (j === i ? !v : v)))} label={`${chosen[i] ? 'Skip' : 'Include'} ${s.text}`} />
            <span className="text-lg">{s.text}</span>
            {s.alreadyListed && <span className="ml-2 text-sm text-slate-500">already on the list</span>}
          </li>
        ))}
      </ul>
      <ErrorText>{error ?? (shoppingListId ? null : 'No shopping list found.')}</ErrorText>
      <div className="flex gap-2">
        <Button onClick={() => void add()} disabled={busy || count === 0 || !shoppingListId}>
          {busy ? 'Adding…' : `Add ${count} item${count === 1 ? '' : 's'} to Shopping`}
        </Button>
        <Button variant="secondary" onClick={() => onDone(0)}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
