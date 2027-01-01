import { useState } from 'react'
import { Button, ErrorText } from '../../components/ui'
import { formatIngredient, scaleIngredient } from '../../lib/ingredients'
import { friendlyError, supabase } from '../../lib/supabase'
import type { Recipe } from '../../lib/types'
import { suggestionsFromIngredients, type ListedItem } from './shopping'
import { ShoppingPreview } from './ShoppingPreview'

/** A recipe for cooking from: scalable servings, ingredients and numbered steps. */
export function RecipeView({ recipe, householdId, shoppingListId, currentItems, onEdit, onDeleted, onPlan, onAddedToShopping }: {
  recipe: Recipe
  householdId: string
  shoppingListId: string | null
  currentItems: ListedItem[]
  onEdit: () => void
  onDeleted: () => void
  onPlan: () => void
  onAddedToShopping: (count: number) => void
}) {
  const [servings, setServings] = useState(recipe.servings)
  const [shopping, setShopping] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const factor = servings / recipe.servings
  const steps = (recipe.method ?? '').split('\n').map((s) => s.trim()).filter(Boolean)

  async function remove() {
    if (!supabase) return
    if (!confirm) {
      setConfirm(true)
      return
    }
    const { error } = await supabase.from('recipes').delete().eq('id', recipe.id)
    if (error) setError(friendlyError(error))
    else onDeleted()
  }

  return (
    <article className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-slate-600 night:text-slate-400">Serves</span>
        <Button variant="secondary" aria-label="Fewer servings" onClick={() => setServings((s) => Math.max(1, s - 1))}>
          −
        </Button>
        <span className="w-8 text-center text-xl font-semibold" aria-live="polite">
          {servings}
        </span>
        <Button variant="secondary" aria-label="More servings" onClick={() => setServings((s) => Math.min(50, s + 1))}>
          +
        </Button>
        {servings !== recipe.servings && (
          <button type="button" className="min-h-11 text-sm text-brand-600 underline" onClick={() => setServings(recipe.servings)}>
            Reset to {recipe.servings}
          </button>
        )}
      </div>

      <section>
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Ingredients</h3>
        {recipe.ingredients.length === 0 ? (
          <p className="mt-2 text-slate-500">No ingredients added.</p>
        ) : (
          <ul className="mt-2 space-y-1.5 text-lg">
            {recipe.ingredients.map((i) => (
              <li key={i.id} className="flex gap-2">
                <span aria-hidden="true">•</span>
                {formatIngredient(scaleIngredient(i, factor))}
              </li>
            ))}
          </ul>
        )}
      </section>

      {steps.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Method</h3>
          <ol className="mt-2 space-y-3 text-lg">
            {steps.map((s, n) => (
              <li key={n} className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-base font-semibold night:bg-slate-800">{n + 1}</span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {shopping && (
        <section className="rounded-card bg-slate-50 p-4 ring-1 ring-slate-200 night:bg-slate-950 night:ring-slate-800" aria-label="Add to Shopping">
          <h3 className="mb-2 font-semibold">Add to Shopping (serves {servings})</h3>
          <ShoppingPreview
            householdId={householdId}
            shoppingListId={shoppingListId}
            suggestions={suggestionsFromIngredients(recipe.ingredients.map((i) => scaleIngredient(i, factor)), currentItems)}
            onDone={(n) => {
              setShopping(false)
              onAddedToShopping(n)
            }}
          />
        </section>
      )}

      {recipe.tags.length > 0 && (
        <ul aria-label="Tags" className="flex flex-wrap gap-1">
          {recipe.tags.map((t) => (
            <li key={t} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 night:bg-slate-800 night:text-slate-300">
              {t}
            </li>
          ))}
        </ul>
      )}
      {recipe.notes && <p className="rounded-control bg-amber-50 p-3 text-amber-900">{recipe.notes}</p>}
      {recipe.source_url && (
        <a href={recipe.source_url} target="_blank" rel="noreferrer noopener" className="inline-block min-h-11 py-2 text-brand-600 underline">
          Original recipe
        </a>
      )}

      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-2">
        {recipe.ingredients.length > 0 && !shopping && <Button onClick={() => setShopping(true)}>Add ingredients to Shopping</Button>}
        <Button variant={recipe.ingredients.length > 0 ? 'secondary' : 'primary'} onClick={onPlan}>
          Add to meal plan
        </Button>
        <Button variant="secondary" onClick={onEdit}>
          Edit
        </Button>
        <Button variant="danger" onClick={() => void remove()}>
          {confirm ? 'Tap to delete' : 'Delete'}
        </Button>
      </div>
    </article>
  )
}
