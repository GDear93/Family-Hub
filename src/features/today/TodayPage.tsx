import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { useNow } from '../../hooks/useNow'
import { useToday } from '../../hooks/useToday'
import { useWakeLock } from '../../hooks/useWakeLock'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronDown, ChevronRight, CloudSun, LayoutGrid, ShoppingBasket, Timer, type LucideIcon } from 'lucide-react'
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
import { LayoutPicker, type TileInfo } from './LayoutPicker'
import { layoutOf, readSettings, writeSettings, type TileId, type TodaySettings } from './layout'
import { TickList } from '../lists/TickList'
import type { List } from '../../lib/types'

const card = 'rounded-card bg-surface p-5 shadow-card ring-1 ring-slate-200/70 night:bg-slate-900 night:ring-slate-800'

const LIST_KEYS = { list: 'fh-today-list', list2: 'fh-today-list-2' }
type ListTile = keyof typeof LIST_KEYS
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

/** A Today card. On iPad the main tiles fill their space and scroll inside. */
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
  // Each list tile shows one list, chosen per device (the wall iPad keeps its choice).
  const [chosen, setChosen] = useState<Record<ListTile, string | null>>(() => ({ list: readSetting(LIST_KEYS.list), list2: readSetting(LIST_KEYS.list2) }))
  const allLists = lists.data.lists
  const firstList = allLists.find((l) => l.id === chosen.list) ?? shopping ?? allLists[0]
  const secondList = allLists.find((l) => l.id === chosen.list2 && l.id !== firstList?.id) ?? allLists.find((l) => l.id !== firstList?.id)
  const shownLists: Record<ListTile, List | undefined> = { list: firstList, list2: secondList }
  const chooseList = (tile: ListTile, id: string) => {
    // Picking the list the other tile has swaps the two, so the same list never shows twice.
    const other: ListTile = tile === 'list' ? 'list2' : 'list'
    const next = { ...chosen, [tile]: id, ...(shownLists[other]?.id === id ? { [other]: shownLists[tile]?.id ?? null } : {}) }
    setChosen(next)
    for (const t of ['list', 'list2'] as const) if (next[t]) writeSetting(LIST_KEYS[t], next[t])
  }
  // iPad layout, arranged in the side panel. Family → Appearance links here with ?layout.
  const [settings, setSettings] = useState<TodaySettings>(readSettings)
  const [params, setParams] = useSearchParams()
  const arranging = params.has('layout')
  const setArranging = (on: boolean) => setParams(on ? { layout: '' } : {}, { replace: true })
  const changeSettings = (next: TodaySettings) => {
    setSettings(next)
    writeSettings(next)
  }
  // Display mode keeps the screen awake: meant for the kitchen iPad.
  const [displayMode, setDisplayMode] = useState(false)
  const wake = useWakeLock(displayMode)

  const tiles: TileInfo[] = [
    { id: 'calendar', name: 'Calendar', icon: CARD_ICONS.calendar, colour: CARD_COLOURS.calendar },
    { id: 'chores', name: 'Chores', icon: CARD_ICONS.chores, colour: CARD_COLOURS.chores },
    { id: 'list', name: firstList?.name ?? 'List', icon: CARD_ICONS[firstList?.kind === 'shopping' ? 'shopping' : 'lists'], colour: CARD_COLOURS.lists },
    // A second list only makes sense when there is one.
    ...(secondList && allLists.length > 1 ? [{ id: 'list2' as const, name: secondList.name, icon: CARD_ICONS[secondList.kind === 'shopping' ? 'shopping' : 'lists'], colour: CARD_COLOURS.lists }] : []),
    { id: 'meals', name: 'Meals', icon: CARD_ICONS.meals, colour: CARD_COLOURS.meals },
    { id: 'weather', name: 'Weather', icon: CARD_ICONS.weather, colour: CARD_COLOURS.weather },
    { id: 'countdowns', name: 'Countdowns', icon: CARD_ICONS.countdown, colour: CARD_COLOURS.countdown },
  ]
  const layout = layoutOf(settings)
  const order = settings.order.filter((id) => tiles.some((t) => t.id === id))
  const placed = order.slice(0, layout.slots.length)
  // The second list and an empty countdown card only show when someone has put them in the layout.
  const below = order.slice(layout.slots.length).filter((id) => id !== 'list2' && (id !== 'countdowns' || countdowns.length > 0) && (id !== 'weather' || household))

  function renderListTile(tile: ListTile, className: string) {
    const list = shownLists[tile]
    const items = list ? lists.data.items.filter((i) => i.list_id === list.id && !i.done) : []
    return (
      <Card
        className={className}
        title={list?.name ?? 'Lists'}
        to={list ? `/lists?list=${list.id}` : '/lists'}
        icon={list?.kind === 'shopping' ? 'shopping' : 'lists'}
        heading={
          allLists.length > 1 && list ? (
            <span className="relative inline-flex max-w-full items-center">
              <select
                aria-label={tile === 'list' ? 'Choose which list to show' : 'Choose the second list to show'}
                value={list.id}
                onChange={(e) => chooseList(tile, e.target.value)}
                className="min-h-11 max-w-full cursor-pointer appearance-none truncate rounded-control bg-slate-100 py-1 pr-8 pl-3 text-base font-bold text-slate-800 hover:bg-slate-200 night:bg-slate-800 night:text-slate-100 night:hover:bg-slate-700"
              >
                {allLists.map((l) => (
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
        {list ? (
          <TickList key={list.id} items={items} members={members} empty={list.kind === 'shopping' ? 'Nothing on the shopping list.' : 'Nothing to do.'} onChanged={lists.refresh} />
        ) : (
          <Empty>No lists yet.</Empty>
        )}
      </Card>
    )
  }

  function renderTile(id: TileId, className: string) {
    switch (id) {
      case 'calendar':
        return <TodayCalendar events={events.data} members={members} today={today} tz={tz} wideDays={settings.days} className={className} />
      case 'chores':
        return (
          <Card title="Chores" to="/chores" icon="chores" className={className}>
            {household ? (
              <TodayChores householdId={household.id} members={members} me={me} chores={chores.data.chores} completions={chores.data.completions} today={today} onChanged={chores.refresh} compact />
            ) : (
              <Empty>Sign in to see chores.</Empty>
            )}
          </Card>
        )
      case 'list':
      case 'list2':
        return renderListTile(id, className)
      case 'meals':
        return (
          <Card title="Meals" to="/meals" icon="meals" className={className}>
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
        )
      case 'weather':
        return (
          <Card title="Weather" icon="weather" className={className}>
            {household ? <WeatherCard household={household} /> : <Empty>Sign in to see the weather.</Empty>}
          </Card>
        )
      case 'countdowns':
        return (
          <Card title="Countdowns" to="/calendar" icon="countdown" className={className}>
            {countdowns.length === 0 ? (
              <Empty>No countdowns yet. Turn on “Countdown” for an event in the calendar.</Empty>
            ) : (
              <ul className="space-y-2">
                {countdowns.map((c) => (
                  <li key={c.key} className="flex items-baseline justify-between gap-3">
                    <span className="text-lg">{c.title}</span>
                    <span className="shrink-0 text-2xl font-semibold tabular-nums">{countdownLabel(c.days)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )
    }
  }

  return (
    <div className="mx-auto max-w-7xl md:h-full">
      {/* iPad: header plus the chosen layout of tiles, filling the screen. Phone: stacked. */}
      <div className="flex flex-col gap-4 p-4 md:h-full md:p-5">
      <header className="flex shrink-0 items-center justify-between gap-4">
        <Greeting />
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setArranging(true)}
            className="hidden min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-slate-500 hover:bg-slate-100 md:flex night:hover:bg-slate-800"
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            Layout
          </button>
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

      <div className={`grid gap-4 md:min-h-0 md:flex-1 ${layout.grid}`} data-testid="today-tiles">
        {placed.map((id, i) => (
          // A new layout restarts the calendar, so it scrolls to now for its new height.
          <Fragment key={id === 'calendar' ? `calendar-${layout.id}-${i}` : id}>{renderTile(id, layout.slots[i])}</Fragment>
        ))}
      </div>
      </div>

      {/* Below the fold on iPad: scroll down for anything not in the layout. */}
      <div className="grid gap-4 px-4 pb-4 md:grid-cols-3 md:px-5 md:pb-5">
        {below.map((id) => (
          <Fragment key={id}>{renderTile(id, id === 'calendar' ? 'md:col-span-2 md:h-[30rem]' : '')}</Fragment>
        ))}
      </div>

      {arranging && <LayoutPicker settings={settings} tiles={tiles} onChange={changeSettings} onClose={() => setArranging(false)} />}
    </div>
  )
}
