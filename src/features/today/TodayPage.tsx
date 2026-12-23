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
import { TodayCalendar } from './TodayCalendar'
import { TickList } from '../lists/TickList'

const card = 'rounded-card bg-surface p-5 shadow-card ring-1 ring-slate-200/70 night:bg-slate-900 night:ring-slate-800'

type CardIcon = 'weather' | 'countdown' | 'shopping' | Section

const CARD_ICONS: Record<CardIcon, LucideIcon> = { ...SECTION_ICONS, weather: CloudSun, countdown: Timer, shopping: ShoppingBasket }
const CARD_COLOURS: Record<CardIcon, string> = { ...SECTION_BG, weather: 'bg-sec-calendar', countdown: 'bg-sec-today', shopping: 'bg-sec-lists' }

/** A Today card. On iPad the four main tiles fill their quarter and scroll inside. */
function Card({ title, to, icon, children, className = '' }: { title: string; to?: string; icon: CardIcon; children: ReactNode; className?: string }) {
  const Icon = CARD_ICONS[icon]
  return (
    <section className={`${card} flex min-h-0 flex-col ${className}`} aria-label={title}>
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
      <div className="mt-2 min-h-0 flex-1 text-slate-700 md:overflow-y-auto night:text-slate-300">{children}</div>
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

  const todoWithItems = todoLists.filter((t) => t.items.length > 0)

  return (
    <div className="mx-auto max-w-7xl md:h-full">
      {/* iPad: header plus a 2×2 of the four main tiles, filling the screen. Phone: stacked. */}
      <div className="flex flex-col gap-4 p-4 md:h-full md:p-5">
      <header className="flex shrink-0 items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">
          {greeting(now)}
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
            <p className="font-display text-2xl font-bold tabular-nums" data-testid="clock">
              {formatClock(now)}
            </p>
            <p className="text-sm font-medium text-slate-500 night:text-slate-400">{formatLongDate(now)}</p>
          </div>
        </div>
      </header>

      <div className="grid gap-4 md:min-h-0 md:flex-1 md:grid-cols-2 md:grid-rows-2" data-testid="today-tiles">
        <TodayCalendar events={events.data} members={members} today={today} tz={tz} />
        <Card title="To do" to={todoLists.length === 1 ? `/lists?list=${todoLists[0].list.id}` : '/lists'} icon="lists">
          {todoWithItems.length === 0 ? (
            <Empty>Nothing to do.</Empty>
          ) : (
            todoWithItems.map(({ list, items }) => (
              <div key={list.id} className="mb-2" aria-label={list.name} role="group">
                {todoLists.length > 1 && (
                  <Link to={`/lists?list=${list.id}`} className="block pt-1 text-sm font-semibold text-slate-500 hover:text-slate-800 night:text-slate-400">
                    {list.name}
                  </Link>
                )}
                <TickList items={items} members={members} empty="Nothing to do." onChanged={lists.refresh} />
              </div>
            ))
          )}
        </Card>
        <Card title="Shopping" to={shopping ? `/lists?list=${shopping.id}` : '/lists'} icon="shopping">
          <TickList items={shoppingItems} members={members} empty="Nothing on the shopping list." onChanged={lists.refresh} />
        </Card>
        <Card title="Chores" to="/chores" icon="chores">
          {household ? (
            <TodayChores householdId={household.id} members={members} me={me} chores={chores.data.chores} completions={chores.data.completions} today={today} onChanged={chores.refresh} compact />
          ) : (
            <Empty>Sign in to see chores.</Empty>
          )}
        </Card>
      </div>
      </div>

      {/* Below the fold on iPad: scroll down for meals, weather and countdowns. */}
      <div className="grid gap-4 px-4 pb-4 md:grid-cols-3 md:px-5 md:pb-5">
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
