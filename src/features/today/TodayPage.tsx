import { useState, type ReactNode } from 'react'
import { useNow } from '../../hooks/useNow'
import { useWakeLock } from '../../hooks/useWakeLock'
import { Link } from 'react-router-dom'
import { ChevronRight, CloudSun, ShoppingBasket, Timer, type LucideIcon } from 'lucide-react'
import { SECTION_BG, SECTION_ICONS, type Section } from '../../components/icons'
import { formatClock, formatLongDate, greeting, todayInZone } from '../../lib/time'
import { useHousehold } from '../../household/context'
import { TodayChores } from '../chores/TodayChores'
import { useChores } from '../chores/useChores'
import { useLists } from '../lists/useLists'
import { useEvents } from '../calendar/useEvents'
import { useMeals } from '../meals/useMeals'
import { SLOTS } from '../meals/slots'
import { countdownLabel, upcomingCountdowns } from '../calendar/countdowns'
import { WeatherCard } from './WeatherCard'
import { WeekAgenda } from './WeekAgenda'

const card = 'rounded-card bg-surface p-5 shadow-card ring-1 ring-slate-200/70 night:bg-slate-900 night:ring-slate-800'

type CardIcon = 'weather' | 'countdown' | 'shopping' | Section

const CARD_ICONS: Record<CardIcon, LucideIcon> = { ...SECTION_ICONS, weather: CloudSun, countdown: Timer, shopping: ShoppingBasket }
const CARD_COLOURS: Record<CardIcon, string> = { ...SECTION_BG, weather: 'bg-sec-calendar', countdown: 'bg-sec-today', shopping: 'bg-sec-lists' }

function Card({ title, to, icon, children, className = '' }: { title: string; to?: string; icon: CardIcon; children: ReactNode; className?: string }) {
  const Icon = CARD_ICONS[icon]
  return (
    <section className={`${card} ${className}`} aria-label={title}>
      <h2 className="flex items-center gap-2.5 text-base font-bold text-slate-800 night:text-slate-100">
        <span className={`flex h-8 w-8 items-center justify-center rounded-control ${CARD_COLOURS[icon]} text-white`} aria-hidden="true">
          <Icon className="h-4.5 w-4.5" strokeWidth={2.4} />
        </span>
        <span className="mr-auto">{title}</span>
        {to && (
          <Link to={to} className="flex min-h-11 items-center gap-0.5 px-1 text-sm font-semibold text-slate-500 hover:text-slate-800 night:text-slate-400" aria-label={`Open ${title}`}>
            Open
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </h2>
      <div className="mt-3 text-slate-700 night:text-slate-300">{children}</div>
    </section>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-slate-500 night:text-slate-400">{children}</p>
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
  const countdowns = upcomingCountdowns(events.data, today, tz)
  const shopping = lists.data.lists.find((l) => l.kind === 'shopping')
  const shoppingItems = shopping ? lists.data.items.filter((i) => i.list_id === shopping.id && !i.done) : []
  const todoLists = lists.data.lists
    .filter((l) => l.kind === 'todo')
    .map((l) => ({ list: l, items: lists.data.items.filter((i) => i.list_id === l.id && !i.done) }))
  // Display mode keeps the screen awake: meant for the kitchen iPad.
  const [displayMode, setDisplayMode] = useState(false)
  const wake = useWakeLock(displayMode)

  return (
    <div className="mx-auto max-w-7xl p-4 md:p-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold md:text-3xl">
          {greeting(now)}
          {me ? `, ${me.display_name}` : ''}
        </h1>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setDisplayMode((v) => !v)}
            className={`hidden min-h-11 rounded-full px-3 text-xs font-semibold md:block ${displayMode ? 'bg-brand-100 text-brand-800 night:bg-slate-800 night:text-brand-200' : 'text-slate-500 hover:bg-slate-100 night:hover:bg-slate-800'}`}
            aria-pressed={displayMode}
            title="Keeps the screen awake, for the kitchen iPad"
          >
            {displayMode ? (wake.active ? 'Staying awake' : 'Keep-awake unsupported') : 'Keep awake'}
          </button>
          <div className="text-right leading-tight">
            <p className="font-display text-2xl font-bold tabular-nums md:text-3xl" data-testid="clock">
              {formatClock(now)}
            </p>
            <p className="text-sm font-medium text-slate-500 night:text-slate-400">{formatLongDate(now)}</p>
          </div>
        </div>
      </header>

      <div className="mt-4">
        <WeekAgenda events={events.data} members={members} today={today} tz={tz} />
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {todoLists.map(({ list, items }) => (
          <Card key={list.id} title={list.name} to={`/lists?list=${list.id}`} icon="lists">
            {items.length === 0 ? (
              <Empty>Nothing to do.</Empty>
            ) : (
              <>
                <ul className="space-y-1.5">
                  {items.slice(0, 6).map((i) => {
                    const who = members.find((m) => m.id === i.assignee_id)
                    return (
                      <li key={i.id} className="flex items-center gap-2.5">
                        <span className="h-4 w-4 shrink-0 rounded-full border-2 border-slate-300 night:border-slate-600" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate text-slate-800 night:text-slate-100">{i.text}</span>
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
                {items.length > 6 && <p className="mt-2 text-sm text-slate-500">and {items.length - 6} more</p>}
              </>
            )}
          </Card>
        ))}
        <Card title="Shopping" to={shopping ? `/lists?list=${shopping.id}` : '/lists'} icon="shopping">
          {shoppingItems.length === 0 ? (
            <Empty>Nothing on the shopping list.</Empty>
          ) : (
            <>
              <p className="font-medium">
                {shoppingItems.length} item{shoppingItems.length === 1 ? '' : 's'}
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {shoppingItems.slice(0, 8).map((i) => (
                  <li key={i.id} className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700 night:bg-slate-800 night:text-slate-200">
                    {i.text}
                  </li>
                ))}
              </ul>
              {shoppingItems.length > 8 && <p className="mt-2 text-sm text-slate-500">and {shoppingItems.length - 8} more</p>}
            </>
          )}
        </Card>
        <Card title="Meals" to="/meals" icon="meals">
          {meals.data.plan.length === 0 ? (
            <Empty>Nothing planned today.</Empty>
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
        <Card title="Chores" to="/chores" icon="chores">
          {household ? (
            <TodayChores householdId={household.id} members={members} me={me} chores={chores.data.chores} completions={chores.data.completions} today={today} onChanged={chores.refresh} compact />
          ) : (
            <Empty>Sign in to see chores.</Empty>
          )}
        </Card>
        {household && (
          <Card title="Weather" icon="weather">
            <WeatherCard household={household} />
          </Card>
        )}
        {countdowns.length > 0 && (
          <Card title="Countdowns" to="/calendar" icon="countdown">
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
      </div>
    </div>
  )
}
