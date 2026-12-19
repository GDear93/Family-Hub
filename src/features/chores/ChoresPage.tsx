import { useState } from 'react'
import { Button, Card, ErrorText, MemberDot, SignInNeeded } from '../../components/ui'
import { useNow } from '../../hooks/useNow'
import { useHousehold } from '../../household/context'
import { describeRepeat } from '../../lib/recurrence'
import { friendlyError, supabase } from '../../lib/supabase'
import { todayInZone } from '../../lib/time'
import type { Chore } from '../../lib/types'
import { ChoreForm } from './ChoreForm'
import { TodayChores } from './TodayChores'
import { useChores } from './useChores'

export function ChoresPage() {
  const { household, members, me } = useHousehold()
  const today = todayInZone(useNow(60_000), household?.timezone)
  const { data, error: loadError, refresh } = useChores(household?.id, today)
  const [editing, setEditing] = useState<Chore | 'new' | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!household || !supabase) return <SignInNeeded title="Chores" />
  const client = supabase

  async function remove(chore: Chore) {
    setError(null)
    const { error } = await client.from('chores').delete().eq('id', chore.id)
    if (error) setError(friendlyError(error))
    setConfirmDelete(null)
    await refresh()
  }

  const formDone = () => {
    setEditing(null)
    void refresh()
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6 md:p-10">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">Chores</h1>
        {editing === null && <Button onClick={() => setEditing('new')}>Add chore</Button>}
      </div>
      <ErrorText>{error ?? loadError}</ErrorText>

      {editing !== null && (
        <Card title={editing === 'new' ? 'New chore' : 'Edit chore'}>
          <ChoreForm householdId={household.id} members={members} today={today} chore={editing === 'new' ? undefined : editing} onDone={formDone} />
        </Card>
      )}

      <Card title="Today">
        <TodayChores householdId={household.id} members={members} me={me} chores={data.chores} completions={data.completions} today={today} onChanged={refresh} />
      </Card>

      <Card title="All chores">
        {data.chores.length === 0 ? (
          <p className="text-slate-500">No chores yet. Add one, like "Feed the cat" for Arthur every day.</p>
        ) : (
          <ul className="divide-y divide-slate-200 night:divide-slate-800">
            {data.chores.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{c.title}</p>
                  <p className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
                    {describeRepeat(c.rrule, c.start_date)}
                    {c.assignee_ids.map((id) => {
                      const m = members.find((x) => x.id === id)
                      return m ? (
                        <span key={id} className="flex items-center gap-1">
                          <MemberDot colour={m.colour} size="h-2.5 w-2.5" />
                          {m.display_name}
                        </span>
                      ) : null
                    })}
                  </p>
                </div>
                <Button variant="secondary" onClick={() => setEditing(c)}>
                  Edit
                </Button>
                <Button variant="danger" onClick={() => (confirmDelete === c.id ? void remove(c) : setConfirmDelete(c.id))}>
                  {confirmDelete === c.id ? 'Tap to confirm' : 'Delete'}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
