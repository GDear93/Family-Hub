import { useRef, useState, type FormEvent } from 'react'
import { Button, Card, ErrorText, MemberDot, SignInNeeded, TickButton, PageHeader } from '../../components/ui'
import { useHousehold } from '../../household/context'
import { friendlyError, supabase } from '../../lib/supabase'
import type { List, ListItem, Member } from '../../lib/types'
import { useLists } from './useLists'
import { SwipeRow, UndoBar } from './SwipeRow'
import { EditListForm, NewListForm } from './ListSettings'

function ItemRow({ item, list, members, onToggle, onSave, onDelete }: {
  item: ListItem
  list: List
  members: Member[]
  onToggle: () => void
  onSave: (text: string, assigneeId: string | null) => void
  onDelete: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(item.text)
  const [assignee, setAssignee] = useState(item.assignee_id ?? '')
  const who = members.find((m) => m.id === item.assignee_id)

  if (editing) {
    return (
      <li className="space-y-2 py-3">
        <input
          aria-label="Item text"
          className="block min-h-11 w-full rounded-control border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900"
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />
        {list.kind === 'todo' && (
          <select aria-label="Assigned to" className="min-h-11 w-full rounded-control border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">Anyone</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}
              </option>
            ))}
          </select>
        )}
        <div className="flex gap-2">
          <Button disabled={!text.trim()} onClick={() => { onSave(text.trim(), assignee || null); setEditing(false) }}>
            Save
          </Button>
          <Button variant="secondary" onClick={() => { setText(item.text); setAssignee(item.assignee_id ?? ''); setEditing(false) }}>
            Cancel
          </Button>
          <Button variant="danger" className="ml-auto" onClick={onDelete}>
            Delete
          </Button>
        </div>
      </li>
    )
  }

  return (
    <SwipeRow onDelete={onDelete} label={item.text}>
      <TickButton checked={item.done} onToggle={onToggle} label={`${item.done ? 'Untick' : 'Tick'} ${item.text}`} />
      <button type="button" className="min-h-11 min-w-0 flex-1 text-left text-lg" onClick={() => setEditing(true)} aria-label={`Edit ${item.text}`}>
        <span className={item.done ? 'text-slate-400 line-through' : ''}>{item.text}</span>
      </button>
      {who && (
        <span className="flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-sm night:bg-slate-800">
          <MemberDot colour={who.colour} size="h-2.5 w-2.5" />
          {who.display_name}
        </span>
      )}
      <button type="button" onClick={onDelete} aria-label={`Delete ${item.text}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl leading-none text-slate-400 hover:bg-slate-100 hover:text-red-600 night:hover:bg-slate-800">
        ×
      </button>
    </SwipeRow>
  )
}

export function ListsPage() {
  const { household, members } = useHousehold()
  const { data, setData, error: loadError, refresh } = useLists(household?.id)
  // ?list=<id> (from the Today screen) opens that list.
  const [selectedId, setSelectedId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('list'))
  const [newText, setNewText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [undo, setUndo] = useState<ListItem | null>(null)
  const [managing, setManaging] = useState<'new' | 'edit' | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  if (!household || !supabase) return <SignInNeeded title="Lists" />
  const client = supabase
  const householdId = household.id

  const list = data.lists.find((l) => l.id === selectedId) ?? data.lists[0]
  const items = list ? data.items.filter((i) => i.list_id === list.id) : []
  const todo = items.filter((i) => !i.done)
  const done = items.filter((i) => i.done).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))

  // Optimistic update, then the server; realtime/refresh brings everyone in line.
  async function run(change: (items: ListItem[]) => ListItem[], action: () => PromiseLike<{ error: { message: string } | null }>) {
    setError(null)
    setData((d) => ({ ...d, items: change(d.items) }))
    const { error } = await action()
    if (error) {
      setError(friendlyError(error))
      await refresh()
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    const text = newText.trim()
    if (!text || !list) return
    setNewText('')
    inputRef.current?.focus()
    const temp: ListItem = { id: `temp-${crypto.randomUUID()}`, list_id: list.id, text, done: false, done_at: null, assignee_id: null, created_at: new Date().toISOString() }
    await run(
      (all) => [...all, temp],
      () => client.from('list_items').insert({ household_id: householdId, list_id: list.id, text }),
    )
    await refresh()
  }

  const toggle = (item: ListItem) => {
    const done = !item.done
    const done_at = done ? new Date().toISOString() : null
    return run(
      (all) => all.map((i) => (i.id === item.id ? { ...i, done, done_at } : i)),
      () => client.from('list_items').update({ done, done_at }).eq('id', item.id),
    )
  }

  const save = (item: ListItem, text: string, assignee_id: string | null) =>
    run(
      (all) => all.map((i) => (i.id === item.id ? { ...i, text, assignee_id } : i)),
      () => client.from('list_items').update({ text, assignee_id }).eq('id', item.id),
    )

  const remove = (item: ListItem) => {
    setUndo(item)
    return run(
      (all) => all.filter((i) => i.id !== item.id),
      () => client.from('list_items').delete().eq('id', item.id),
    )
  }

  const restore = (item: ListItem) => {
    setUndo(null)
    return run(
      (all) => [...all, item],
      () => client.from('list_items').insert({ id: item.id, household_id: householdId, list_id: item.list_id, text: item.text, done: item.done, done_at: item.done_at, assignee_id: item.assignee_id }),
    )
  }

  const clearDone = () => {
    const ids = done.map((i) => i.id)
    return run(
      (all) => all.filter((i) => !ids.includes(i.id)),
      () => client.from('list_items').delete().in('id', ids),
    )
  }

  return (
    <div className="mx-auto max-w-3xl p-6 md:p-10">
      <PageHeader title="Lists" section="lists" />

      <div role="tablist" aria-label="Lists" className="mt-4 flex gap-2 overflow-x-auto">
        {data.lists.map((l) => {
          const count = data.items.filter((i) => i.list_id === l.id && !i.done).length
          const active = l.id === list?.id
          return (
            <button
              key={l.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedId(l.id)}
              className={`min-h-11 shrink-0 rounded-full px-4 text-base font-medium ${active ? 'bg-brand-800 text-white' : 'bg-surface text-slate-700 ring-1 ring-slate-200 night:bg-slate-900 night:text-slate-300 night:ring-slate-800'}`}
            >
              {l.name}
              {count > 0 && <span className="ml-2 opacity-75">{count}</span>}
            </button>
          )
        })}
        <button type="button" onClick={() => setManaging('new')} className="min-h-11 shrink-0 rounded-full px-4 text-base font-medium text-brand-600 ring-1 ring-dashed ring-slate-300 night:text-slate-300 night:ring-slate-700">
          + New list
        </button>
      </div>

      {managing === 'new' && (
        <Card title="New list" className="mt-4">
          <NewListForm
            householdId={householdId}
            nextSort={Math.max(-1, ...data.lists.map((l) => l.sort)) + 1}
            onDone={(id) => {
              setManaging(null)
              if (id) setSelectedId(id)
              void refresh()
            }}
          />
        </Card>
      )}
      {managing === 'edit' && list && (
        <Card title={`Edit “${list.name}”`} className="mt-4">
          <EditListForm
            key={list.id}
            list={list}
            itemCount={items.length}
            isOnlyShoppingList={list.kind === 'shopping' && data.lists.filter((l) => l.kind === 'shopping').length === 1}
            onDone={(deleted) => {
              setManaging(null)
              if (deleted) setSelectedId(null)
              void refresh()
            }}
          />
        </Card>
      )}

      {list && managing === null && (
        <div className="mt-2 flex justify-end">
          <button type="button" className="min-h-11 px-2 text-sm text-slate-500 underline" onClick={() => setManaging('edit')}>
            Edit this list
          </button>
        </div>
      )}

      {list && (
        <>
          <form onSubmit={add} className="mt-4 flex gap-2">
            <input
              ref={inputRef}
              aria-label={`Add to ${list.name}`}
              placeholder={list.kind === 'shopping' ? 'Add an item, e.g. milk' : 'Add a to-do'}
              className="block min-h-12 min-w-0 flex-1 rounded-control border border-slate-300 bg-surface px-4 text-lg outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/30 night:border-slate-700 night:bg-slate-900"
              value={newText}
              maxLength={200}
              enterKeyHint="done"
              onChange={(e) => setNewText(e.target.value)}
            />
            <Button type="submit" disabled={!newText.trim()} className="min-h-12">
              Add
            </Button>
          </form>
          <ErrorText>{error ?? loadError}</ErrorText>

          <ul className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-slate-200/70 night:divide-slate-800 night:bg-slate-900 night:ring-slate-800" aria-label={`${list.name} items`}>
            {todo.length === 0 && <li className="py-6 text-center text-slate-500">{list.kind === 'shopping' ? 'Nothing on the shopping list.' : 'Nothing to do. Nice.'}</li>}
            {todo.map((item) => (
              <ItemRow key={item.id} item={item} list={list} members={members} onToggle={() => void toggle(item)} onSave={(t, a) => void save(item, t, a)} onDelete={() => void remove(item)} />
            ))}
          </ul>

          {done.length > 0 && (
            <section className="mt-6" aria-label="Done">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Done ({done.length})</h2>
                <Button variant="secondary" onClick={() => void clearDone()}>
                  Clear done
                </Button>
              </div>
              <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-card bg-surface ring-1 ring-slate-200/70 night:divide-slate-800 night:bg-slate-900 night:ring-slate-800">
                {done.map((item) => (
                  <ItemRow key={item.id} item={item} list={list} members={members} onToggle={() => void toggle(item)} onSave={(t, a) => void save(item, t, a)} onDelete={() => void remove(item)} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {undo && <UndoBar key={undo.id} text={undo.text} onUndo={() => void restore(undo)} onDismiss={() => setUndo(null)} />}
    </div>
  )
}
