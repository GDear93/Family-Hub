/**
 * The Today screen's layout on an iPad: an arrangement of tiles plus the order things go in them.
 * Saved per device, so the kitchen iPad can differ from anyone's own.
 */
export const TILES = ['calendar', 'chores', 'list', 'meals', 'weather', 'countdowns', 'list2'] as const
export type TileId = (typeof TILES)[number]

export const LAYOUTS = [
  // Classes are written out in full so Tailwind picks them up. They only apply from iPad width.
  { id: 'big-left', name: 'Big left', grid: 'md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:grid-rows-2', slots: ['md:row-span-2', '', ''] },
  { id: 'big-left-3', name: 'Big left, three right', grid: 'md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:grid-rows-3', slots: ['md:row-span-3', '', '', ''] },
  { id: 'big-top', name: 'Big top', grid: 'md:grid-cols-2 md:grid-rows-[minmax(0,3fr)_minmax(0,2fr)]', slots: ['md:col-span-2', '', ''] },
  { id: 'quarters', name: 'Four equal', grid: 'md:grid-cols-2 md:grid-rows-2', slots: ['', '', '', ''] },
  { id: 'halves', name: 'Two halves', grid: 'md:grid-cols-2 md:grid-rows-1', slots: ['', ''] },
  { id: 'columns', name: 'Three columns', grid: 'md:grid-cols-3 md:grid-rows-1', slots: ['', '', ''] },
] as const
export type LayoutId = (typeof LAYOUTS)[number]['id']
export type Layout = (typeof LAYOUTS)[number]

export const CALENDAR_DAYS = [1, 2, 3, 4, 5] as const

export interface TodaySettings {
  layout: LayoutId
  /** Every tile, most important first. The first few fill the layout; the rest go underneath. */
  order: TileId[]
  /** Days shown in the calendar tile on iPad. */
  days: number
}

export const DEFAULT_SETTINGS: TodaySettings = { layout: 'big-left', order: [...TILES], days: 3 }

const KEY = 'fh-today-layout'

/** Tidies anything read from storage, so an old or damaged setting can never break the screen. */
export function cleanSettings(raw: unknown): TodaySettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const known = (Array.isArray(r.order) ? r.order : []).filter((t): t is TileId => (TILES as readonly unknown[]).includes(t))
  return {
    layout: LAYOUTS.find((l) => l.id === r.layout)?.id ?? DEFAULT_SETTINGS.layout,
    order: [...new Set([...known, ...TILES])],
    days: CALENDAR_DAYS.find((d) => d === r.days) ?? DEFAULT_SETTINGS.days,
  }
}

export function readSettings(): TodaySettings {
  try {
    return cleanSettings(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return cleanSettings(null)
  }
}

export function writeSettings(s: TodaySettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // private mode: the choice just isn't remembered
  }
}

export function layoutOf(s: TodaySettings): Layout {
  return LAYOUTS.find((l) => l.id === s.layout) ?? LAYOUTS[0]
}

/** Puts `tile` in a slot; whatever was there takes the tile's old place. */
export function placeTile(order: TileId[], slot: number, tile: TileId): TileId[] {
  const from = order.indexOf(tile)
  if (from < 0 || from === slot) return order
  const next = [...order]
  next[from] = order[slot]
  next[slot] = tile
  return next
}
