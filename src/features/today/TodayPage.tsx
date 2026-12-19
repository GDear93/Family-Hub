import { useState, type ReactNode } from 'react'
import { useNow } from '../../hooks/useNow'
import { useWakeLock } from '../../hooks/useWakeLock'
import { Link } from 'react-router-dom'
import { formatClock, formatLongDate, greeting, todayInZone } from '../../lib/time'
import { useHousehold } from '../../household/context'
import { TodayChores } from '../chores/TodayChores'
import { useChores } from '../chores/useChores'
import { useLists } from '../lists/useLists'
import { expandEvents, onDay, timeLabel } from '../calendar/expand'
import { useEvents } from '../calendar/useEvents'
import { useMeals } from '../meals/useMeals'
import { SLOTS } from '../meals/slots'
import { countdownLabel, upcomingCountdowns } from '../calendar/countdowns'
import { WeatherCard } from './WeatherCard'

const card = 'rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 night:bg-slate-900 night:ring-slate-800'

function Card({ title, to, children }: { title: string; to?: string; children: ReactNode }) {
  return (
    <section className={card} aria-label={title}>
      <h2 className="flex items-center justify-between text-sm font-semibold uppercase tracking-wide text-slate-500">
        {title}
        {to && (
          <Link to={to} className="text-xs normal-case tracking-normal text-brand-600 night:text-slate-400">
            Open
          </Link>
        )}
      </h2>
      <div className="mt-3 text-slate-700 night:text-slate-300">{children}</div>
    </section>
  )
}

export function TodayPage() {
  const now = useNow()
  const { me, household, members } = useHousehold()
  const today = todayInZone(now, household?.timezone)
  const chores = useChores(household?.id, today)
  const lists = useLists(household?.id)
  const events = useEvents(household?.id)
  const tz = household?.timezone ?? 'Europe/London'
  const meals = useMeals(household?.id, today, today)
  const todaysEvents = onDay(expandEvents(events.data, today, today, tz), today, tz)
  const countdowns = upcomingCountdowns(events.data, today, tz)
  const shopping = lists.data.lists.find((l) => l.kind === 'shopping')
  const shoppingItems = shopping ? lists.data.items.filter((i) => i.list_id === shopping.id && !i.done) : []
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
          className="hidden min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 md:block night:border-slate-700 night:text-slate-300"
          aria-pressed={displayMode}
          title="Keeps the screen awake, for the kitchen iPad"
        >
          {displayMode ? (wake.active ? 'Screen staying awake' : 'Keep-awake not supported here') : 'Keep screen awake'}
        </button>
      </header>

      <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {household && (
          <Card title="Weather">
            <WeatherCard household={household} />
          </Card>
        )}
        {countdowns.length > 0 && (
          <Card title="Countdowns" to="/calendar">
            <ul className="space-y-2">
              {countdowns.map((c) => (
                <li key={c.key} className="flex items-baseline justify-between gap-3">
                  <span className="text-lg">{c.title}</span>
                  <span className="shrink-0 text-2xl font-semibold tabular-nums">{countdownLabel(c.days)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Card title="Today's events" to="/calendar">
          {todaysEvents.length === 0 ? (
            'Nothing planned today.'
          ) : (
            <ul className="space-y-2">
              {todaysEvents.map((o) => {
                const colour = members.find((m) => m.id === o.event.member_ids[0])?.colour ?? '#64748b'
                return (
                  <li key={o.key} className="flex gap-3">
                    <span className="w-1 shrink-0 rounded-full" style={{ backgroundColor: colour }} aria-hidden="true" />
                    <span>
                      <span className="block text-sm text-slate-500">{timeLabel(o, today, tz)}</span>
                      <span className="block text-lg font-medium text-slate-900 night:text-slate-100">{o.event.title}</span>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
        <Card title="Meals" to="/meals">
          {meals.data.plan.length === 0 ? (
            'Nothing planned today.'
          ) : (
            <ul className="space-y-2">
              {SLOTS.map(({ slot, label }) => {
                const planned = meals.data.plan.filter((m) => m.slot === slot)
                if (planned.length === 0) return null
                return (
                  <li key={slot}>
                    <span className="block text-sm text-slate-500">{label}</span>
                    <span className="block text-lg font-medium text-slate-900 night:text-slate-100">{planned.map((m) => meals.data.recipes.find((r) => r.id === m.recipe_id)?.title ?? m.note).join(', ')}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
        <Card title="Chores" to="/chores">
          {household ? (
            <TodayChores householdId={household.id} members={members} me={me} chores={chores.data.chores} completions={chores.data.completions} today={today} onChanged={chores.refresh} compact />
          ) : (
            'Sign in to see chores.'
          )}
        </Card>
        <Card title="Shopping" to="/lists">
          {shoppingItems.length === 0 ? (
            'Nothing on the shopping list.'
          ) : (
            <>
              <p className="font-medium">
                {shoppingItems.length} item{shoppingItems.length === 1 ? '' : 's'}
              </p>
              <ul className="mt-1 list-inside list-disc">
                {shoppingItems.slice(0, 6).map((i) => (
                  <li key={i.id}>{i.text}</li>
                ))}
              </ul>
              {shoppingItems.length > 6 && <p className="mt-1 text-sm text-slate-500">and {shoppingItems.length - 6} more</p>}
            </>
          )}
        </Card>
      </div>
    </div>
  )
}
