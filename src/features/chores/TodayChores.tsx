import { useState } from 'react'
import { ErrorText, MemberDot, TickButton } from '../../components/ui'
import type { Chore, ChoreCompletion, Member } from '../../lib/types'
import { choresDueOn, groupByMember, overdueChores, setChoreDone } from './useChores'

/** "since yesterday", "since Mon", or "since 5 Dec". */
function dueLabel(dueDate: string, today: string): string {
  const [y, m, d] = dueDate.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  const days = (Date.parse(`${today}T00:00:00Z`) - date.getTime()) / 86_400_000
  if (days === 1) return 'since yesterday'
  const fmt = days < 7 ? { weekday: 'short' as const } : { day: 'numeric' as const, month: 'short' as const }
  return `since ${new Intl.DateTimeFormat('en-GB', { ...fmt, timeZone: 'UTC' }).format(date)}`
}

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
  // Missed earlier and not ticked off yet: carried over until done or the next time it's due.
  // Ones ticked on this screen stay visible (ticked) until the page is reloaded.
  const [carried, setCarried] = useState<Record<string, string>>({})
  const overdue = overdueChores(chores, completions, today)
  const overdueDate: Record<string, string> = Object.fromEntries(
    Object.entries({ ...carried, ...Object.fromEntries(overdue.map((o) => [o.chore.id, o.dueDate])) }).filter(([id]) => !due.some((c) => c.id === id)),
  )
  const shown = [...chores.filter((c) => overdueDate[c.id]), ...due]
  const groups = groupByMember(shown, members.map((m) => m.id))
  const isDone = (c: Chore) => pending[c.id] ?? completions.some((x) => x.chore_id === c.id && x.due_date === (overdueDate[c.id] ?? today))

  if (shown.length === 0) return <p className="text-slate-500">No chores today.</p>

  async function toggle(chore: Chore, done: boolean) {
    setError(null)
    setPending((p) => ({ ...p, [chore.id]: done }))
    const dueDate = overdueDate[chore.id] ?? today
    if (overdueDate[chore.id]) setCarried((c) => ({ ...c, [chore.id]: dueDate }))
    try {
      await setChoreDone(householdId, chore, dueDate, done, me?.id ?? null)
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
        const doneCount = g.chores.filter(isDone).length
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
                const done = isDone(c)
                const late = overdueDate[c.id]
                return (
                  <li key={c.id} className="flex items-center gap-1">
                    <TickButton checked={done} colour={member?.colour} onToggle={() => void toggle(c, !done)} label={`${done ? 'Untick' : 'Tick'} ${c.title}${member ? ` for ${member.display_name}` : ''}`} />
                    <span className={`text-lg ${done ? 'text-slate-400 line-through' : ''}`}>{c.title}</span>
                    {late && !done && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-sm font-medium text-red-800 night:bg-red-950 night:text-red-300">Overdue · {dueLabel(late, today)}</span>}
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
