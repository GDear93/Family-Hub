import { LayoutGrid } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getNightSetting, getTheme, setNightSetting, setTheme, THEMES, type NightSetting, type ThemeId } from '../../lib/theme'

const NIGHT_OPTIONS: [NightSetting, string][] = [
  ['auto', 'Automatic (21:00–07:00)'],
  ['light', 'Always light'],
  ['dark', 'Always dark'],
]

/** Theme and dark-mode choice for this device. */
export function Appearance() {
  const [theme, setThemeState] = useState<ThemeId>(getTheme)
  const [night, setNightState] = useState<NightSetting>(getNightSetting)

  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="Theme" className="grid gap-3 sm:grid-cols-2">
        {THEMES.map((t) => {
          const on = t.id === theme
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setTheme(t.id)
                setThemeState(t.id)
              }}
              className={`flex items-center gap-3 rounded-control p-3 text-left ring-2 transition-colors ${on ? 'bg-brand-50 ring-brand-500 night:bg-slate-800' : 'bg-slate-50 ring-transparent hover:ring-slate-200 night:bg-slate-800/50 night:hover:ring-slate-700'}`}
            >
              <span className="grid h-14 w-14 shrink-0 grid-cols-2 overflow-hidden rounded-control ring-1 ring-black/5" aria-hidden="true">
                {t.swatches.map((c) => (
                  <span key={c} style={{ backgroundColor: c }} />
                ))}
              </span>
              <span className="min-w-0">
                <span className="block text-base font-bold text-slate-900 night:text-slate-50" style={{ fontFamily: `'${t.font}'` }}>
                  {t.name}
                </span>
                <span className="block text-sm text-slate-500 night:text-slate-400">{t.blurb}</span>
              </span>
            </button>
          )
        })}
      </div>
      <div>
        <label htmlFor="night-setting" className="block text-sm font-medium text-slate-700 night:text-slate-300">
          Dark mode
        </label>
        <select
          id="night-setting"
          className="mt-1 min-h-11 w-full rounded-control border border-slate-200 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900"
          value={night}
          onChange={(e) => {
            const v = e.target.value as NightSetting
            setNightSetting(v)
            setNightState(v)
          }}
        >
          {NIGHT_OPTIONS.map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <Link to="/?layout" className="hidden min-h-11 items-center gap-2 font-semibold text-brand-700 md:inline-flex night:text-brand-200">
        <LayoutGrid className="h-5 w-5" aria-hidden="true" />
        Arrange the Today screen
      </Link>
      <p className="text-sm text-slate-500">Saved on this device only, so the kitchen iPad can look different from your phone.</p>
    </div>
  )
}
