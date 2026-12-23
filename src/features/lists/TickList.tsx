import { useState } from 'react'
import { ErrorText, TickButton } from '../../components/ui'
import { friendlyError, supabase } from '../../lib/supabase'
import type { ListItem, Member } from '../../lib/types'

/**
 * Open items you can tick off in place (Today screen). Items ticked here stay on screen, ticked,
 * until the page reloads, so a mis-tap is easy to undo.
 */
export function TickList({ items, members, empty, onChanged }: { items: ListItem[]; members: Member[]; empty: string; onChanged?: () => void }) {
  const [ticked, setTicked] = useState<Record<string, ListItem>>({})
  const [error, setError] = useState<string | null>(null)
  const open = items.filter((i) => !i.done && !ticked[i.id])
  const shown = [...open, ...Object.values(ticked)].sort((a, b) => a.created_at.localeCompare(b.created_at))

  async function toggle(item: ListItem) {
    if (!supabase) return
    setError(null)
    const done = !ticked[item.id]
    const without = (t: Record<string, ListItem>) => Object.fromEntries(Object.entries(t).filter(([id]) => id !== item.id))
    setTicked((t) => (done ? { ...t, [item.id]: item } : without(t)))
    const { error } = await supabase.from('list_items').update({ done, done_at: done ? new Date().toISOString() : null }).eq('id', item.id)
    if (error) {
      setError(friendlyError(error))
      setTicked((t) => (done ? without(t) : { ...t, [item.id]: item }))
    }
    onChanged?.()
  }

  if (shown.length === 0) return <p className="text-slate-500 night:text-slate-400">{empty}</p>
  return (
    <>
      <ul>
        {shown.map((i) => {
          const done = !!ticked[i.id]
          const who = members.find((m) => m.id === i.assignee_id)
          return (
            <li key={i.id} className="flex items-center gap-1">
              <TickButton checked={done} colour={who?.colour} onToggle={() => void toggle(i)} label={`${done ? 'Untick' : 'Tick'} ${i.text}`} />
              <span className={`min-w-0 flex-1 text-lg ${done ? 'text-slate-400 line-through' : 'text-slate-800 night:text-slate-100'}`}>{i.text}</span>
              {who && (
                <span className="flex shrink-0 items-center gap-1 text-sm text-slate-500">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: who.colour }} aria-hidden="true" />
                  {who.display_name}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <ErrorText>{error}</ErrorText>
    </>
  )
}
