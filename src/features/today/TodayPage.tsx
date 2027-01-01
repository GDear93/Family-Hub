import { useMemo, useState, type ReactNode } from 'react'
import { useNow } from '../../hooks/useNow'
import { useToday } from '../../hooks/useToday'
import { useWakeLock } from '../../hooks/useWakeLock'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight, CloudSun, ShoppingBasket, Timer, type LucideIcon } from 'lucide-react'
import { SECTION_BG, SECTION_ICONS, type Section } from '../../components/icons'
import { formatClock, formatLongDate, greeting } from '../../lib/time'
import { useHousehold } from '../../household/context'
import { TodayChores } from '../chores/TodayChores'
import { useChores } from '../chores/useChores'
import { useLists } from '../lists/useLists'
import { useEvents } from '../calendar/useEvents'
import { useTodayMeals } from '../meals/useMeals'
import { SLOTS } from '../meals/slots'
import { countdownLabel, upcomingCountdowns } from '../calendar/countdowns'
import { WeatherCard } from './WeatherCard'
import { TodayCalendar } from './TodayCalendar'
import { TickList } from '../lists/TickList'

const card = 'rounded-card bg-surface p-5 shadow-card ring-1 ring-slate-200/70 night:bg-slate-900 night:ring-slate-800'

const LIST_KEY = 'fh-today-list'
function readSetting(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function writeSetting(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // private mode: the choice just isn't remembered
  }
}

type CardIcon = 'weather' | 'countdown' | 'shopping' | Section

const CARD_ICONS: Record<CardIcon, LucideIcon> = { ...SECTION_ICONS, weather: CloudSun, countdown: Timer, shopping: ShoppingBasket }
const CARD_COLOURS: Record<CardIcon, string> = { ...SECTION_BG, weather: 'bg-sec-calendar', countdown: 'bg-sec-today', shopping: 'bg-sec-lists' }

/** A Today card. On iPad the four main tiles fill their quarter and scroll inside. */
function Card({ title, to, icon, children, className = '', heading }: { title: string; to?: string; icon: CardIcon; children: ReactNode; className?: string; heading?: ReactNode }) {
  const Icon = CARD_ICONS[icon]
  return (
    <section className={`${card} flex min-h-0 flex-col ${className}`} aria-label={title}>
      <h2 className="flex items-center gap-2.5 text-base font-bold text-slate-800 night:text-slate-100">
        <span className={`flex h-8 w-8 items-center justify-center rounded-control ${CARD_COLOURS[icon]} text-white`} aria-hidden="true">
          <Icon className="h-4.5 w-4.5" strokeWidth={2.4} />
        </span>
        <span className="mr-auto min-w-0">{heading ?? title}</span>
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

// The clock ticks in its own small components so the rest of the screen isn't redrawn with it.
function Greeting() {
  return <h1 className="text-2xl font-bold">{greeting(useNow())}</h1>
}

function Clock() {
  const now = useNow()
  return (
    <div className="text-right leading-tight">
      <p className="font-display text-2xl font-bold tabular-nums" data-testid="clock">
        {formatClock(now)}
      </p>
      <p className="text-sm font-medium text-slate-500 night:text-slate-400">{formatLongDate(now)}</p>
    </div>
  )
}

export function TodayPage() {
  const { me, household, members } = useHousehold()
  const today = useToday(household?.timezone)
  const chores = useChores(household?.id, today)
  const lists = useLists(household?.id)
  const events = useEvents(household?.id)
  const tz = household?.timezone ?? 'Europe/London'
  const meals = useTodayMeals(household?.id, today)
  const countdowns = useMemo(() => upcomingCountdowns(events.data, today, tz), [events.data, today, tz])
  const shopping = lists.data.lists.find((l) => l.kind === 'shopping')
  // The list tile shows one list, chosen per device (the wall iPad keeps its choice).
  const [chosenList, setChosenList] = useState<string | null>(() => readSetting(LIST_KEY))
  const shownList = lists.data.lists.find((l) => l.id === chosenList) ?? shopping ?? lists.data.lists[0]
  const shownItems = shownList ? lists.data.items.filter((i) => i.list_id === shownList.id && !i.done) : []
  const chooseList = (id: string) => {
    setChosenList(id)
    writeSetting(LIST_KEY, id)
  }
  // Display mode keeps the screen awake: meant for the kitchen iPad.
  const [displayMode, setDisplayMode] = useState(false)
  const wake = useWakeLock(displayMode)

  return (
    <div className="mx-auto max-w-7xl md:h-full">
      {/* iPad: header plus a 2×2 of the four main tiles, filling the screen. Phone: stacked. */}
      <div className="flex flex-col gap-4 p-4 md:h-full md:p-5">
      <header className="flex shrink-0 items-center justify-between gap-4">
        <Greeting />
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
          <Clock />
        </div>
      </header>

      <div className="grid gap-4 md:min-h-0 md:flex-1 md:grid-cols-[3fr_2fr] md:grid-rows-2" data-testid="today-tiles">
        {/* iPad: calendar down the left, full height; chores and a chosen list stacked on the right. */}
        <TodayCalendar events={events.data} members={members} today={today} tz={tz} className="md:row-span-2" />
        <Card title="Chores" to="/chores" icon="chores">
          {household ? (
            <TodayChores householdId={household.id} members={members} me={me} chores={chores.data.chores} completions={chores.data.completions} today={today} onChanged={chores.refresh} compact />
          ) : (
            <Empty>Sign in to see chores.</Empty>
          )}
        </Card>
        <Card
          title={shownList?.name ?? 'Lists'}
          to={shownList ? `/lists?list=${shownList.id}` : '/lists'}
          icon={shownList?.kind === 'shopping' ? 'shopping' : 'lists'}
          heading={
            lists.data.lists.length > 1 && shownList ? (
              <span className="relative inline-flex max-w-full items-center">
                <select
                  aria-label="Choose which list to show"
                  value={shownList.id}
                  onChange={(e) => chooseList(e.target.value)}
                  className="min-h-11 max-w-full cursor-pointer appearance-none truncate rounded-control bg-slate-100 py-1 pr-8 pl-3 text-base font-bold text-slate-800 hover:bg-slate-200 night:bg-slate-800 night:text-slate-100 night:hover:bg-slate-700"
                >
                  {lists.data.lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 h-4 w-4 text-slate-500" aria-hidden="true" />
              </span>
            ) : undefined
          }
        >
          {shownList ? (
            <TickList key={shownList.id} items={shownItems} members={members} empty={shownList.kind === 'shopping' ? 'Nothing on the shopping list.' : 'Nothing to do.'} onChanged={lists.refresh} />
          ) : (
            <Empty>No lists yet.</Empty>
          )}
        </Card>
      </div>
      </div>

      {/* Below the fold on iPad: scroll down for meals, weather and countdowns. */}
      <div className="grid gap-4 px-4 pb-4 md:grid-cols-3 md:px-5 md:pb-5">
        <Card title="Meals" to="/meals" icon="meals">
          {meals.data.length === 0 ? (
            <Empty>Nothing planned today.</Empty>
          ) : (
            <ul className="space-y-2">
              {SLOTS.map(({ slot, label }) => {
                const planned = meals.data.filter((m) => m.slot === slot)
                if (planned.length === 0) return null
                return (
                  <li key={slot}>
                    <span className="block text-sm text-slate-500">{label}</span>
                    <span className="block text-lg font-medium text-slate-900 night:text-slate-100">{planned.map((m) => m.title).join(', ')}</span>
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
