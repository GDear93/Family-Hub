import { useState, type FormEvent } from 'react'
import { Button, ErrorText, TextField } from '../../components/ui'
import { formatIngredient, parseIngredient } from '../../lib/ingredients'
import { friendlyError, supabase } from '../../lib/supabase'
import type { Recipe } from '../../lib/types'
import { SUGGESTED_TAGS } from './search'
import { importRecipe, type ImportedRecipe } from './importRecipe'
import { parseRecipeText } from './recipeText'

interface Draft {
  title: string
  servings: number
  ingredients: string
  method: string
  sourceUrl: string
  notes: string
  tags: string[]
}

function draftFrom(recipe?: Recipe, imported?: ImportedRecipe): Draft {
  if (imported) {
    return { title: imported.title, servings: imported.servings ?? 4, ingredients: imported.ingredients.join('\n'), method: imported.method.join('\n'), sourceUrl: imported.sourceUrl, notes: '', tags: [] }
  }
  return {
    title: recipe?.title ?? '',
    servings: recipe?.servings ?? 4,
    ingredients: recipe?.ingredients.map((i) => formatIngredient(i)).join('\n') ?? '',
    method: recipe?.method ?? '',
    sourceUrl: recipe?.source_url ?? '',
    notes: recipe?.notes ?? '',
    tags: recipe?.tags ?? [],
  }
}

/** Pick suggested tags or type your own. */
function TagEditor({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [custom, setCustom] = useState('')
  const has = (t: string) => tags.some((x) => x.toLowerCase() === t.toLowerCase())
  const toggle = (t: string) => onChange(has(t) ? tags.filter((x) => x.toLowerCase() !== t.toLowerCase()) : [...tags, t].slice(0, 20))
  const options = [...SUGGESTED_TAGS, ...tags.filter((t) => !SUGGESTED_TAGS.some((s) => s.toLowerCase() === t.toLowerCase()))]
  function addCustom() {
    const t = custom.trim().replace(/,/g, ' ').slice(0, 30)
    if (t && !has(t)) onChange([...tags, t].slice(0, 20))
    setCustom('')
  }
  return (
    <fieldset>
      <legend className="text-sm font-medium text-slate-700 night:text-slate-300">Tags (optional)</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((t) => (
          <button key={t} type="button" aria-pressed={has(t)} onClick={() => toggle(t)} className={`min-h-11 rounded-full px-4 text-sm font-medium ${has(t) ? 'bg-brand-800 text-white' : 'bg-surface text-slate-700 ring-1 ring-slate-300 night:bg-slate-900 night:text-slate-300 night:ring-slate-700'}`}>
            {t}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input aria-label="New tag" placeholder="Add your own, e.g. Sunday roast" className="block min-h-11 min-w-0 flex-1 rounded-control border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900" value={custom} maxLength={30} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom() } }} />
        <Button variant="secondary" onClick={addCustom} disabled={!custom.trim()}>
          Add tag
        </Button>
      </div>
    </fieldset>
  )
}

const area = 'mt-1 block w-full rounded-control border border-slate-300 bg-surface px-3 py-2 text-base night:border-slate-700 night:bg-slate-900'

/** Add, edit or import a recipe. Ingredients are typed one per line and parsed on save. */
export function RecipeForm({ householdId, recipe, imported, onDone }: { householdId: string; recipe?: Recipe; imported?: ImportedRecipe; onDone: (id?: string) => void }) {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(recipe, imported))
  const [pasting, setPasting] = useState(false)
  const [pasted, setPasted] = useState('')
  const [importUrl, setImportUrl] = useState('')
  const [importing, setImporting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const sourceOk = !draft.sourceUrl.trim() || /^https?:\/\//i.test(draft.sourceUrl.trim())
  const valid = draft.title.trim().length > 0 && draft.servings >= 1 && draft.servings <= 50 && sourceOk

  async function runImport() {
    if (!importUrl.trim()) return
    setImporting(true)
    setError(null)
    try {
      const r = await importRecipe(importUrl)
      setDraft((d) => ({ ...d, title: r.title, servings: r.servings ?? d.servings, ingredients: r.ingredients.join('\n'), method: r.method.join('\n'), sourceUrl: r.sourceUrl }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.')
    }
    setImporting(false)
  }

  function sortPasted() {
    const r = parseRecipeText(pasted)
    setDraft((d) => ({
      ...d,
      title: r.title || d.title,
      servings: r.servings ?? d.servings,
      ingredients: r.ingredients.length ? r.ingredients.join('\n') : d.ingredients,
      method: r.method.length ? r.method.join('\n') : d.method,
    }))
    setPasting(false)
    setPasted('')
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !valid) return
    setBusy(true)
    setError(null)
    const fields = {
      title: draft.title.trim(),
      servings: draft.servings,
      method: draft.method.trim() || null,
      notes: draft.notes.trim() || null,
      source_url: draft.sourceUrl.trim() || null,
      tags: draft.tags,
    }
    const ingredients = draft.ingredients
      .split('\n')
      .map((l) => parseIngredient(l))
      .filter((i) => i.name)
    try {
      let id = recipe?.id
      if (id) {
        const { error } = await supabase.from('recipes').update(fields).eq('id', id)
        if (error) throw error
        const { error: delError } = await supabase.from('recipe_ingredients').delete().eq('recipe_id', id)
        if (delError) throw delError
      } else {
        const { data, error } = await supabase.from('recipes').insert({ household_id: householdId, ...fields }).select('id').single()
        if (error) throw error
        id = (data as { id: string }).id
      }
      if (ingredients.length) {
        const { error } = await supabase.from('recipe_ingredients').insert(ingredients.map((i, sort) => ({ household_id: householdId, recipe_id: id, sort, quantity: i.quantity, unit: i.unit, name: i.name.slice(0, 200) })))
        if (error) throw error
      }
      onDone(id)
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      {imported && <p className="rounded-control bg-emerald-50 p-3 text-emerald-900 night:bg-emerald-950 night:text-emerald-200">Imported. Check it over, add tags, then tap Add recipe.</p>}
      {!recipe && !imported && (
        <div className="rounded-control bg-slate-100 p-3 night:bg-slate-800">
          <label htmlFor="import-url" className="block text-sm font-medium text-slate-700 night:text-slate-300">
            Import from a recipe website (optional)
          </label>
          <div className="mt-1 flex gap-2">
            <input id="import-url" type="url" inputMode="url" placeholder="Paste a recipe link" className="block min-h-11 min-w-0 flex-1 rounded-control border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900" value={importUrl} onChange={(e) => setImportUrl(e.target.value)} />
            <Button variant="secondary" onClick={() => void runImport()} disabled={importing || !/^https?:\/\//i.test(importUrl.trim())}>
              {importing ? 'Importing…' : 'Import'}
            </Button>
          </div>
          <p className="mt-1 text-sm text-slate-500">Works with most big recipe sites. Check it over before saving.</p>
          <div className="mt-3 border-t border-slate-200 pt-3 night:border-slate-700">
            {pasting ? (
              <div className="space-y-2">
                <label htmlFor="paste-text" className="block text-sm font-medium text-slate-700 night:text-slate-300">
                  Paste the recipe text
                </label>
                <textarea id="paste-text" rows={8} className={area} placeholder={'Copy a recipe from a web page, or from a photo of a recipe card (press on the text in Photos, then Select All → Copy).'} value={pasted} maxLength={30000} onChange={(e) => setPasted(e.target.value)} />
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={sortPasted} disabled={!pasted.trim()}>
                    Sort into recipe
                  </Button>
                  <Button variant="secondary" onClick={() => setPasting(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="secondary" onClick={() => setPasting(true)}>
                Paste text instead
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <TextField id="recipe-title" label="Recipe" placeholder="e.g. Chilli con carne" value={draft.title} maxLength={120} onChange={(e) => set('title', e.target.value)} required />
        <TextField id="recipe-servings" label="Serves" type="number" inputMode="numeric" min={1} max={50} value={draft.servings} onChange={(e) => set('servings', Number(e.target.value))} required />
      </div>

      <div>
        <label htmlFor="recipe-ingredients" className="block text-sm font-medium text-slate-700 night:text-slate-300">
          Ingredients, one per line
        </label>
        <textarea id="recipe-ingredients" rows={8} className={area} placeholder={'500g beef mince\n1 onion, chopped\n1 x 400g tin chopped tomatoes\nSalt and pepper'} value={draft.ingredients} onChange={(e) => set('ingredients', e.target.value)} />
      </div>
      <div>
        <label htmlFor="recipe-method" className="block text-sm font-medium text-slate-700 night:text-slate-300">
          Method, one step per line
        </label>
        <textarea id="recipe-method" rows={6} maxLength={20000} className={area} value={draft.method} onChange={(e) => set('method', e.target.value)} />
      </div>
      <TagEditor tags={draft.tags} onChange={(t) => set('tags', t)} />
      <TextField id="recipe-source" label="Link (optional)" type="url" inputMode="url" value={draft.sourceUrl} maxLength={2000} onChange={(e) => set('sourceUrl', e.target.value)} hint={sourceOk ? undefined : 'Links start with https://'} />
      <div>
        <label htmlFor="recipe-notes" className="block text-sm font-medium text-slate-700 night:text-slate-300">
          Notes (optional)
        </label>
        <textarea id="recipe-notes" rows={2} maxLength={2000} className={area} placeholder="e.g. Arthur likes it without chilli" value={draft.notes} onChange={(e) => set('notes', e.target.value)} />
      </div>

      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !valid}>
          {busy ? 'Saving…' : recipe ? 'Save recipe' : 'Add recipe'}
        </Button>
        <Button variant="secondary" onClick={() => onDone()}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
