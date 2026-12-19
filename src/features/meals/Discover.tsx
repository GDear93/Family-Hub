import { useEffect, useState, type FormEvent } from 'react'
import { Button, Card, ErrorText } from '../../components/ui'
import { formatIngredient } from '../../lib/ingredients'
import { mealdb, type MealDetail, type MealSummary } from '../../lib/mealdb'
import { friendlyError, supabase } from '../../lib/supabase'
import type { Recipe } from '../../lib/types'

type Mode = 'name' | 'ingredient'

const chip = (on: boolean) =>
  `min-h-10 shrink-0 rounded-full px-3 text-sm font-medium ${on ? 'bg-brand-800 text-white' : 'bg-surface text-slate-700 ring-1 ring-slate-300 night:bg-slate-900 night:text-slate-300 night:ring-slate-700'}`

function MealPreview({ meal, saved, householdId, onSaved, onOpenSaved, onBack }: { meal: MealDetail; saved: Recipe | undefined; householdId: string; onSaved: (id: string) => void; onOpenSaved: (id: string) => void; onBack: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    if (!supabase) return
    setBusy(true)
    setError(null)
    try {
      const { data, error } = await supabase
        .from('recipes')
        .insert({ household_id: householdId, title: meal.title.slice(0, 120), servings: 4, method: meal.method.join('\n').slice(0, 20000) || null, source_url: meal.sourceUrl, tags: meal.tags, notes: 'From TheMealDB. Servings not given; 4 assumed.' })
        .select('id')
        .single()
      if (error) throw error
      const id = (data as { id: string }).id
      if (meal.ingredients.length) {
        const { error: ingError } = await supabase.from('recipe_ingredients').insert(meal.ingredients.map((i, sort) => ({ household_id: householdId, recipe_id: id, sort, quantity: i.quantity, unit: i.unit, name: i.name.slice(0, 200) })))
        if (ingError) throw ingError
      }
      onSaved(id)
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <button type="button" className="mb-2 min-h-11 text-brand-600" onClick={onBack}>
        ‹ Back to results
      </button>
      <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
        {meal.thumb && <img src={`${meal.thumb}/medium`} alt="" className="aspect-square w-full rounded-card object-cover md:w-64" loading="lazy" />}
        <div>
          <h2 className="text-2xl font-semibold">{meal.title}</h2>
          <p className="mt-1 text-slate-500">{meal.tags.join(' · ')}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {saved ? (
              <Button onClick={() => onOpenSaved(saved.id)}>Saved ✓ Open in my recipes</Button>
            ) : (
              <Button onClick={() => void save()} disabled={busy}>
                {busy ? 'Saving…' : 'Save to my recipes'}
              </Button>
            )}
          </div>
          <ErrorText>{error}</ErrorText>
        </div>
      </div>
      <section className="mt-5">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Ingredients</h3>
        <ul className="mt-2 space-y-1 text-lg">
          {meal.ingredients.map((i, n) => (
            <li key={n}>• {formatIngredient(i)}</li>
          ))}
        </ul>
      </section>
      {meal.method.length > 0 && (
        <section className="mt-5">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Method</h3>
          <ol className="mt-2 list-decimal space-y-2 pl-6 text-lg">
            {meal.method.map((s, n) => (
              <li key={n}>{s}</li>
            ))}
          </ol>
        </section>
      )}
      <p className="mt-5 text-sm text-slate-500">
        Recipe from{' '}
        <a href={meal.sourceUrl} target="_blank" rel="noreferrer noopener" className="underline">
          {meal.sourceUrl.includes('themealdb.com') ? 'TheMealDB' : 'the original site'}
        </a>
        . Measures may be in cups or ounces.
      </p>
    </Card>
  )
}

/** Browse TheMealDB for ideas and save recipes into the family's own bank. */
export function Discover({ householdId, savedRecipes, onSaved }: { householdId: string; savedRecipes: Recipe[]; onSaved: (id: string) => void }) {
  const [mode, setMode] = useState<Mode>('ingredient')
  const [query, setQuery] = useState('')
  const [categories, setCategories] = useState<string[]>([])
  const [category, setCategory] = useState<string | null>(null)
  const [results, setResults] = useState<MealSummary[] | null>(null)
  const [selected, setSelected] = useState<MealDetail | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    mealdb.categories().then(setCategories, () => setCategories([]))
  }, [])

  async function run(load: () => Promise<MealSummary[]>) {
    setBusy(true)
    setError(null)
    setSelected(null)
    try {
      setResults(await load())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function open(id: string) {
    setBusy(true)
    setError(null)
    try {
      setSelected(await mealdb.lookup(id))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function surprise() {
    setBusy(true)
    setError(null)
    try {
      setSelected(await mealdb.random())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!query.trim()) return
    setCategory(null)
    void run(() => (mode === 'name' ? mealdb.searchByName(query) : mealdb.searchByIngredient(query)))
  }

  const savedFor = (m: { sourceUrl?: string; title: string }) => savedRecipes.find((r) => (m.sourceUrl && r.source_url === m.sourceUrl) || r.title.toLowerCase() === m.title.toLowerCase())

  if (selected) {
    return <MealPreview meal={selected} saved={savedFor(selected)} householdId={householdId} onSaved={onSaved} onOpenSaved={onSaved} onBack={() => setSelected(null)} />
  }

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="space-y-2">
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Search by">
          <span className="text-sm text-slate-500">Search by</span>
          {(['ingredient', 'name'] as Mode[]).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} className={chip(mode === m)} onClick={() => setMode(m)}>
              {m === 'ingredient' ? 'Main ingredient' : 'Dish name'}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input aria-label="Discover search" type="search" placeholder={mode === 'ingredient' ? 'e.g. chicken, salmon, lentils' : 'e.g. lasagne, curry, pie'} className="block min-h-11 min-w-0 flex-1 rounded-control border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900" value={query} onChange={(e) => setQuery(e.target.value)} />
          <Button type="submit" disabled={busy || !query.trim()}>
            Search
          </Button>
          <Button variant="secondary" onClick={() => void surprise()} disabled={busy}>
            Surprise me
          </Button>
        </div>
      </form>

      {categories.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Categories">
          {categories.map((c) => (
            <button key={c} type="button" aria-pressed={category === c} className={chip(category === c)} onClick={() => { setCategory(c); setQuery(''); void run(() => mealdb.byCategory(c)) }}>
              {c}
            </button>
          ))}
        </div>
      )}

      <ErrorText>{error}</ErrorText>
      {busy && <p className="text-slate-500">Loading…</p>}
      {!busy && results && results.length === 0 && <p className="text-slate-500">Nothing found. Try a simpler word, like “chicken” rather than “chicken thighs”.</p>}
      {!busy && results && results.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {results.slice(0, 60).map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => void open(m.id)} className="w-full overflow-hidden rounded-card bg-surface text-left ring-1 ring-slate-200 night:bg-slate-900 night:ring-slate-800">
                {m.thumb && <img src={`${m.thumb}/small`} alt="" loading="lazy" className="aspect-square w-full object-cover" />}
                <span className="block p-3 font-medium">
                  {m.title}
                  {savedFor(m) && <span className="ml-1 text-sm text-green-700">✓ saved</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!results && !busy && <p className="text-slate-500">Search for ideas, pick a category, or tap “Surprise me”. Saved recipes go into your own recipe bank.</p>}
      <p className="text-xs text-slate-400">
        Recipes and photos from{' '}
        <a href="https://www.themealdb.com" target="_blank" rel="noreferrer noopener" className="underline">
          TheMealDB
        </a>
        .
      </p>
    </div>
  )
}
