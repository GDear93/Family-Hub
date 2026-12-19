import { useState, type FormEvent } from 'react'
import { Button, ErrorText, TextField } from '../../components/ui'
import { friendlyError, supabase } from '../../lib/supabase'
import { searchPlaces, type Place } from '../../lib/weather'
import type { Household } from '../../lib/types'

/** Pick the town the Today screen shows weather for. */
export function WeatherLocation({ household, onSaved }: { household: Household; onSaved: () => void }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Place[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function search(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      setResults(await searchPlaces(query))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Place search failed.')
    }
    setBusy(false)
  }

  async function choose(p: Place) {
    if (!supabase) return
    setBusy(true)
    const { error } = await supabase.from('households').update({ location_name: p.name, latitude: p.latitude, longitude: p.longitude }).eq('id', household.id)
    setBusy(false)
    if (error) setError(friendlyError(error))
    else {
      setResults(null)
      setQuery('')
      onSaved()
    }
  }

  return (
    <div className="space-y-3">
      <p>{household.location_name ? `Showing weather for ${household.location_name}.` : 'No town set yet.'}</p>
      <form onSubmit={search} className="flex items-end gap-2">
        <div className="flex-1">
          <TextField id="weather-town" label="Town or city" placeholder="e.g. Leeds" value={query} onChange={(e) => setQuery(e.target.value)} required />
        </div>
        <Button type="submit" disabled={busy || query.trim().length < 2}>
          Search
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
      {results && results.length === 0 && <p className="text-slate-500">No places found. Try the nearest larger town, or spell out Saint for St.</p>}
      {results && results.length > 0 && (
        <ul className="divide-y divide-slate-200 night:divide-slate-800">
          {results.map((p) => (
            <li key={`${p.latitude},${p.longitude}`}>
              <button type="button" className="min-h-11 w-full py-2 text-left" onClick={() => void choose(p)} disabled={busy}>
                {p.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-500">Weather data by Open-Meteo.com</p>
    </div>
  )
}
