import { useState } from 'react'
import { Button, ErrorText } from '../../components/ui'
import { importRecipe, linkIn, type ImportedRecipe } from './importRecipe'
import { SITES } from './recipeSites'

/** Search recipe sites, then bring a chosen recipe back by pasting its link. */
export function FindRecipes({ onImported }: { onImported: (r: ImportedRecipe) => void }) {
  const [query, setQuery] = useState('')
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function bring(url: string) {
    setBusy(true)
    setError(null)
    try {
      onImported(await importRecipe(url))
      setLink('')
    } catch (err) {
      setError(`${err instanceof Error ? err.message : 'That recipe could not be imported.'} You can also tap New recipe and use Paste text.`)
    }
    setBusy(false)
  }

  const q = query.trim()
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="find-query" className="block text-sm font-medium text-slate-700 night:text-slate-300">
          1. What do you fancy?
        </label>
        <input id="find-query" type="search" placeholder="e.g. chicken traybake" className="mt-1 block min-h-11 w-full rounded-control border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900" value={query} maxLength={80} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div>
        <p className="text-sm font-medium text-slate-700 night:text-slate-300">2. Search for recipes (opens in your browser)</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {SITES.map((s) => (
            <a
              key={s.name}
              href={q ? s.url(q) : undefined}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!q}
              className={`flex min-h-11 items-center rounded-full px-4 text-sm font-medium ring-1 ${q ? 'bg-surface text-slate-800 ring-slate-300 night:bg-slate-900 night:text-slate-200 night:ring-slate-700' : 'pointer-events-none bg-slate-100 text-slate-400 ring-slate-200 night:bg-slate-800 night:ring-slate-700'}`}
            >
              {s.name}
            </a>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor="find-link" className="block text-sm font-medium text-slate-700 night:text-slate-300">
          3. Found one? On its page tap Share → Copy, then paste the link here
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="find-link"
            type="url"
            inputMode="url"
            placeholder="Tap here, then Paste"
            className="block min-h-11 min-w-0 flex-1 rounded-control border border-slate-200 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900"
            value={link}
            disabled={busy}
            onChange={(e) => setLink(e.target.value)}
            onPaste={(e) => {
              // Importing straight from the paste saves a tap.
              const url = linkIn(e.clipboardData.getData('text'))
              if (url) {
                e.preventDefault()
                setLink(url)
                void bring(url)
              }
            }}
          />
          <Button onClick={() => { const url = linkIn(link); if (url) void bring(url); else setError('That doesn’t look like a web link.') }} disabled={busy || !link.trim()}>
            {busy ? 'Importing…' : 'Import'}
          </Button>
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
