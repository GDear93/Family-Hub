import { useState, type ReactNode } from 'react'
import { useNow } from '../../hooks/useNow'
import { useWakeLock } from '../../hooks/useWakeLock'
import { formatClock, formatLongDate, greeting } from '../../lib/time'
import { useHousehold } from '../../household/context'

const card = 'rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 night:bg-slate-900 night:ring-slate-800'

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={card} aria-label={title}>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
      <div className="mt-3 text-slate-700 night:text-slate-300">{children}</div>
    </section>
  )
}

export function TodayPage() {
  const now = useNow()
  const { me } = useHousehold()
  // Display mode keeps the screen awake: meant for the kitchen iPad.
  const [displayMode, setDisplayMode] = useState(false)
  const wake = useWakeLock(displayMode)

  return (
    <div className="mx-auto max-w-6xl p-6 md:p-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-lg text-slate-500">
            {greeting(now)}
            {me ? `, ${me.display_name}` : ''}
          </p>
          <p className="text-7xl font-semibold tabular-nums tracking-tight md:text-8xl" data-testid="clock">
            {formatClock(now)}
          </p>
          <p className="mt-1 text-2xl text-slate-600 night:text-slate-300">{formatLongDate(now)}</p>
        </div>
        <button
          type="button"
          onClick={() => setDisplayMode((v) => !v)}
          className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 night:border-slate-700 night:text-slate-300"
          aria-pressed={displayMode}
        >
          {displayMode ? (wake.active ? 'Display mode on' : 'Display mode (screen lock unsupported)') : 'Start display mode'}
        </button>
      </header>

      <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card title="Today's events">No events yet. Calendar arrives in phase 3.</Card>
        <Card title="Meals">Nothing planned. Meal planner arrives in phase 5.</Card>
        <Card title="Chores">No chores yet. Chores arrive in phase 2.</Card>
      </div>
    </div>
  )
}
