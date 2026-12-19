import { useState } from 'react'
import { ErrorText, MemberDot, TickButton } from '../../components/ui'
import type { Chore, ChoreCompletion, Member } from '../../lib/types'
import { choresDueOn, groupByMember, setChoreDone } from './useChores'

/** Today's chores grouped by person, with ticks. Used on the Chores page and the Today screen. */
export function TodayChores({ householdId, members, me, chores, completions, today, onChanged, compact = false }: {
  householdId: string
  members: Member[]
  me: Member | null
  chores: Chore[]
  completions: ChoreCompletion[]
  today: string
  onChanged: () => Promise<void>
  compact?: boolean
}) {
  const [pending, setPending] = useState<Record<string, boolean>>({})
  const [error, setError] = useState<string | null>(null)
  const due = choresDueOn(chores, today)
  const groups = groupByMember(due, members.map((m) => m.id))

  if (due.length === 0) return <p className="text-slate-500">No chores today.</p>

  async function toggle(chore: Chore, done: boolean) {
    setError(null)
    setPending((p) => ({ ...p, [chore.id]: done }))
    try {
      await setChoreDone(householdId, chore, today, done, me?.id ?? null)
      await onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setPending((p) => {
        const { [chore.id]: _, ...rest } = p
        void _
        return rest
      })
    }
  }

  return (
    <div className={compact ? 'space-y-3' : 'space-y-5'}>
      {groups.map((g) => {
        const member = members.find((m) => m.id === g.memberId)
        const doneCount = g.chores.filter((c) => pending[c.id] ?? completions.some((x) => x.chore_id === c.id)).length
        return (
          <section key={g.memberId ?? 'anyone'} aria-label={member?.display_name ?? 'Anyone'}>
            <h3 className="flex items-center gap-2 font-semibold">
              <MemberDot colour={member?.colour ?? '#94a3b8'} />
              {member?.display_name ?? 'Anyone'}
              <span className="text-sm font-normal text-slate-500">
                {doneCount} of {g.chores.length} done
              </span>
            </h3>
            <ul className="mt-1">
              {g.chores.map((c) => {
                const done = pending[c.id] ?? completions.some((x) => x.chore_id === c.id)
                return (
                  <li key={c.id} className="flex items-center gap-1">
                    <TickButton checked={done} colour={member?.colour} onToggle={() => void toggle(c, !done)} label={`${done ? 'Untick' : 'Tick'} ${c.title}${member ? ` for ${member.display_name}` : ''}`} />
                    <span className={`text-lg ${done ? 'text-slate-400 line-through' : ''}`}>{c.title}</span>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
