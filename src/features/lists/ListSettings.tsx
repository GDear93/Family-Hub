import { useState, type FormEvent } from 'react'
import { Button, ErrorText, TextField } from '../../components/ui'
import { friendlyError, supabase } from '../../lib/supabase'
import type { List } from '../../lib/types'

type Kind = List['kind']

const KIND_LABELS: Record<Kind, string> = { shopping: 'Shopping list', todo: 'To-do list' }

function KindPicker({ value, onChange }: { value: Kind; onChange: (k: Kind) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-slate-700 night:text-slate-300">Type</legend>
      <div className="mt-1 flex gap-2">
        {(Object.keys(KIND_LABELS) as Kind[]).map((k) => (
          <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={`min-h-11 rounded-full px-4 text-sm font-medium ${value === k ? 'bg-brand-800 text-white' : 'bg-surface text-slate-700 ring-1 ring-slate-300 night:bg-slate-900 night:text-slate-300 night:ring-slate-700'}`}>
            {KIND_LABELS[k]}
          </button>
        ))}
      </div>
      <p className="mt-1 text-sm text-slate-500">{value === 'todo' ? 'To-do lists let you assign items to people.' : 'Shopping lists are what meals and recipes add ingredients to.'}</p>
    </fieldset>
  )
}

/** Create a new list. */
export function NewListForm({ householdId, nextSort, onDone }: { householdId: string; nextSort: number; onDone: (id?: string) => void }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<Kind>('todo')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function create(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError(null)
    const { data, error } = await supabase.from('lists').insert({ household_id: householdId, name: name.trim(), kind, sort: nextSort }).select('id').single()
    setBusy(false)
    if (error) setError(friendlyError(error))
    else onDone((data as { id: string }).id)
  }

  return (
    <form onSubmit={create} className="space-y-3">
      <TextField id="new-list-name" label="List name" placeholder="e.g. Holiday packing" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} required autoFocus />
      <KindPicker value={kind} onChange={setKind} />
      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !name.trim()}>
          {busy ? 'Creating…' : 'Create list'}
        </Button>
        <Button variant="secondary" onClick={() => onDone()}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

/** Rename, change type or delete a list. The last shopping list can't be deleted (meals need one). */
export function EditListForm({ list, itemCount, isOnlyShoppingList, onDone }: { list: List; itemCount: number; isOnlyShoppingList: boolean; onDone: (deleted?: boolean) => void }) {
  const [name, setName] = useState(list.name)
  const [kind, setKind] = useState<Kind>(list.kind)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lockedShopping = isOnlyShoppingList

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.from('lists').update({ name: name.trim(), kind: lockedShopping ? 'shopping' : kind }).eq('id', list.id)
    setBusy(false)
    if (error) setError(friendlyError(error))
    else onDone()
  }

  async function remove() {
    if (!supabase) return
    if (!confirm) {
      setConfirm(true)
      return
    }
    setBusy(true)
    const { error } = await supabase.from('lists').delete().eq('id', list.id)
    setBusy(false)
    if (error) setError(friendlyError(error))
    else onDone(true)
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <TextField id="edit-list-name" label="List name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} required />
      {lockedShopping ? <p className="text-sm text-slate-500">This is your only shopping list, so it stays a shopping list.</p> : <KindPicker value={kind} onChange={setKind} />}
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || !name.trim()}>
          Save
        </Button>
        <Button variant="secondary" onClick={() => onDone()}>
          Cancel
        </Button>
        {!lockedShopping && (
          <Button variant="danger" className="sm:ml-auto" onClick={() => void remove()} disabled={busy}>
            {confirm ? `Tap to delete${itemCount ? ` it and its ${itemCount} item${itemCount === 1 ? '' : 's'}` : ''}` : 'Delete list'}
          </Button>
        )}
      </div>
    </form>
  )
}
