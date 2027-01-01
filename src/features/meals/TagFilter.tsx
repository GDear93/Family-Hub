import { X } from 'lucide-react'
import { splitTags } from './search'

/** With this few tags there is nothing to tidy away, so they are all shown as buttons. */
const SHOW_ALL_UP_TO = 8

interface Props {
  tags: string[]
  selected: string[]
  onChange: (tags: string[]) => void
}

export function TagFilter({ tags, selected, onChange }: Props) {
  if (tags.length === 0) return null
  const { key, other } = tags.length <= SHOW_ALL_UP_TO ? { key: tags, other: [] } : splitTags(tags)
  const toggle = (t: string) => onChange(selected.includes(t) ? selected.filter((x) => x !== t) : [...selected, t])
  const chip = 'min-h-11 rounded-full px-3 text-sm font-medium'
  const off = 'bg-surface text-slate-700 ring-1 ring-slate-300 night:bg-slate-900 night:text-slate-300 night:ring-slate-700'
  const on = 'bg-brand-800 text-white'

  return (
    <div role="group" className="flex flex-wrap items-center gap-2" aria-label="Filter by tag">
      {key.map((t) => (
        <button key={t} type="button" aria-pressed={selected.includes(t)} onClick={() => toggle(t)} className={`${chip} ${selected.includes(t) ? on : off}`}>
          {t}
        </button>
      ))}
      {other
        .filter((t) => selected.includes(t))
        .map((t) => (
          <button key={t} type="button" aria-label={`Remove ${t} filter`} onClick={() => toggle(t)} className={`${chip} ${on} inline-flex items-center gap-1`}>
            {t}
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ))}
      {other.some((t) => !selected.includes(t)) && (
        <select aria-label="More tags" value="" onChange={(e) => e.target.value && toggle(e.target.value)} className={`${chip} ${off}`}>
          <option value="">More tags…</option>
          {other
            .filter((t) => !selected.includes(t))
            .map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
        </select>
      )}
      {selected.length > 0 && (
        <button type="button" className="min-h-11 px-2 text-sm text-brand-600 underline" onClick={() => onChange([])}>
          Clear
        </button>
      )}
    </div>
  )
}
