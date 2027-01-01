import { ChevronDown, type LucideIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Button } from '../../components/ui'
import { CALENDAR_DAYS, DEFAULT_SETTINGS, LAYOUTS, layoutOf, placeTile, type TileId, type TodaySettings } from './layout'

export interface TileInfo {
  id: TileId
  name: string
  icon: LucideIcon
  colour: string
}

interface Props {
  settings: TodaySettings
  /** Tiles that can be chosen, in the order to offer them. */
  tiles: TileInfo[]
  onChange: (s: TodaySettings) => void
  onClose: () => void
}

/** Side panel for arranging the Today screen. Changes show on the screen behind straight away. */
export function LayoutPicker({ settings, tiles, onChange, onClose }: Props) {
  const current = layoutOf(settings)
  const doneRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    doneRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const heading = 'text-base font-bold text-slate-800 night:text-slate-100'
  // Work with the tiles on offer (e.g. no second list yet), then keep the others at the end.
  const order = settings.order.filter((id) => tiles.some((t) => t.id === id))
  const put = (slot: number, tile: TileId) => onChange({ ...settings, order: [...new Set([...placeTile(order, slot, tile), ...settings.order])] })

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/20" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="layout-title" onClick={(e) => e.stopPropagation()} className="safe-top flex h-full w-96 max-w-full flex-col overflow-y-auto bg-surface px-5 pb-5 shadow-card night:bg-slate-900">
        <div className="sticky top-0 z-10 -mx-5 flex items-center justify-between bg-surface px-5 py-3 night:bg-slate-900">
          <h2 id="layout-title" className="text-xl font-bold">
            Arrange this screen
          </h2>
          <button ref={doneRef} type="button" onClick={onClose} className="min-h-11 rounded-full bg-brand-700 px-5 font-semibold text-white">
            Done
          </button>
        </div>

        <h3 className={`mt-3 ${heading}`}>1. Pick a layout</h3>
        <div role="radiogroup" aria-label="Layout" className="mt-2 grid grid-cols-3 gap-2">
          {LAYOUTS.map((l) => {
            const on = l.id === current.id
            return (
              <button key={l.id} type="button" role="radio" aria-checked={on} onClick={() => onChange({ ...settings, layout: l.id })} className={`flex flex-col gap-1.5 rounded-control p-2 text-center ring-2 ${on ? 'bg-brand-50 ring-brand-500 night:bg-slate-800' : 'bg-slate-50 ring-transparent night:bg-slate-800/50'}`}>
                <span className={`grid h-14 w-full gap-1 ${l.grid}`} aria-hidden="true">
                  {l.slots.map((c, i) => (
                    <span key={i} className={`rounded-sm ${c} ${on ? 'bg-brand-500' : 'bg-slate-300 night:bg-slate-600'}`} />
                  ))}
                </span>
                <span className="text-xs leading-tight font-semibold text-slate-700 night:text-slate-200">{l.name}</span>
              </button>
            )
          })}
        </div>

        <h3 className={`mt-5 ${heading}`}>2. Choose what goes where</h3>
        <p className="text-sm text-slate-500 night:text-slate-400">Tap a tile to change it.</p>
        <div className={`mt-2 grid h-60 shrink-0 gap-2 ${current.grid}`}>
          {current.slots.map((c, i) => {
            const tile = tiles.find((t) => t.id === order[i]) ?? tiles[0]
            const Icon = tile.icon
            return (
              <div key={i} className={`relative flex min-h-0 min-w-0 flex-col items-center justify-center gap-1 rounded-control bg-slate-100 p-1 text-center ring-1 ring-slate-200 focus-within:ring-2 focus-within:ring-brand-500 night:bg-slate-800 night:ring-slate-700 ${c}`}>
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-white ${tile.colour}`} aria-hidden="true">
                  <Icon className="h-4.5 w-4.5" strokeWidth={2.4} />
                </span>
                <span className="flex max-w-full items-center gap-0.5 text-sm font-semibold text-slate-800 night:text-slate-100" aria-hidden="true">
                  <span className="truncate">{tile.name}</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                </span>
                {/* The real control covers the whole tile, so iOS shows its own easy picker. */}
                <select aria-label={`Tile ${i + 1}`} value={tile.id} onChange={(e) => put(i, e.target.value as TileId)} className="absolute inset-0 h-full w-full cursor-pointer appearance-none text-base opacity-0">
                  {tiles.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )
          })}
        </div>
        <p className="mt-2 text-sm text-slate-500 night:text-slate-400">Anything you leave out is still there: scroll down on Today.</p>

        <h3 className={`mt-5 ${heading}`}>3. Days in the calendar</h3>
        <div role="radiogroup" aria-label="Days in the calendar" className="mt-2 grid grid-cols-5 gap-2">
          {CALENDAR_DAYS.map((d) => (
            <button key={d} type="button" role="radio" aria-checked={d === settings.days} onClick={() => onChange({ ...settings, days: d })} className={`min-h-11 rounded-control font-semibold ring-2 ${d === settings.days ? 'bg-brand-50 text-brand-800 ring-brand-500 night:bg-slate-800 night:text-brand-200' : 'bg-slate-50 text-slate-700 ring-transparent night:bg-slate-800/50 night:text-slate-300'}`}>
              {d}
            </button>
          ))}
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <p className="text-sm text-slate-500 night:text-slate-400">Saved on this device only.</p>
          <Button variant="secondary" onClick={() => onChange(DEFAULT_SETTINGS)}>
            Reset
          </Button>
        </div>
      </div>
    </div>
  )
}
