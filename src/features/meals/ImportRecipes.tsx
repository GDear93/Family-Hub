import { useRef, useState } from 'react'
import { Button, ErrorText } from '../../components/ui'
import { friendlyError, supabase } from '../../lib/supabase'
import { MAX_FILE_BYTES, newOnly, parseRecipeFile } from './recipeFile'

/** "Import recipes": loads a recipes file (or this app's data export) into the recipe bank. */
export function ImportRecipes({ householdId, existingTitles, onDone }: { householdId: string; existingTitles: string[]; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<string | null>(null)

  async function load(file: File) {
    if (!supabase) return
    const client = supabase
    setError(null)
    setResult(null)
    if (file.size > MAX_FILE_BYTES) return setError('That file is too big (over 2 MB).')
    setBusy(true)
    try {
      const { add, skipped } = newOnly(parseRecipeFile(await file.text()), existingTitles)
      let added = 0
      for (const r of add) {
        const { ingredients, ...fields } = r
        const { data, error } = await client.from('recipes').insert({ household_id: householdId, ...fields }).select('id').single()
        if (error) throw error
        if (ingredients.length) {
          const { error: ingError } = await client
            .from('recipe_ingredients')
            .insert(ingredients.map((i, sort) => ({ household_id: householdId, recipe_id: data.id, sort, quantity: i.quantity, unit: i.unit, name: i.name })))
          if (ingError) {
            await client.from('recipes').delete().eq('id', data.id)
            throw ingError
          }
        }
        added++
      }
      const parts = [`Added ${added} recipe${added === 1 ? '' : 's'}.`]
      if (skipped.length) parts.push(`Skipped ${skipped.length} you already have: ${skipped.slice(0, 5).join(', ')}${skipped.length > 5 ? '…' : ''}.`)
      setResult(parts.join(' '))
      if (added) onDone()
    } catch (e) {
      setError(friendlyError(e))
      onDone()
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <>
      <input ref={input} type="file" accept=".json,application/json" className="hidden" data-testid="import-file" onChange={(e) => e.target.files?.[0] && void load(e.target.files[0])} />
      <Button variant="secondary" onClick={() => input.current?.click()} disabled={busy}>
        {busy ? 'Importing…' : 'Import recipes'}
      </Button>
      {(result || error) && (
        <div className="basis-full" role="status">
          {result && <p className="text-slate-700 night:text-slate-300">{result}</p>}
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </>
  )
}
