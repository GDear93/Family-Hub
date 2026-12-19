import { formatIngredient, mergeIngredients, type Ingredient } from '../../lib/ingredients'
import type { PlannedMeal, Recipe } from '../../lib/types'

export interface ShoppingSuggestion {
  text: string
  /** Already on the shopping list (not ticked), so unticked by default. */
  alreadyListed: boolean
}

/** Merged ingredients for the planned recipes, flagging what's already on the shopping list. */
export function shoppingSuggestions(plan: PlannedMeal[], recipes: Recipe[], currentItems: string[]): ShoppingSuggestion[] {
  return suggestionsFromIngredients(plan.flatMap((m) => recipes.find((r) => r.id === m.recipe_id)?.ingredients ?? []), currentItems)
}

/** Merged shopping suggestions for any set of ingredients (e.g. one recipe, scaled). */
export function suggestionsFromIngredients(ingredients: Ingredient[], currentItems: string[]): ShoppingSuggestion[] {
  const listed = currentItems.map((t) => t.toLowerCase())
  // You can't buy half an onion or half a tin: round countable things up.
  const COUNTABLE = new Set([null, 'clove', 'tin', 'pack', 'bunch', 'slice', 'handful'])
  return mergeIngredients(ingredients).map((merged) => {
    const i = merged.quantity !== null && COUNTABLE.has(merged.unit) ? { ...merged, quantity: Math.ceil(merged.quantity - 1e-9) } : merged
    const name = i.name.toLowerCase().replace(/,.*$/, '').trim()
    return { text: formatIngredient(i), alreadyListed: listed.some((t) => t.includes(name) || (name.includes(t) && t.length > 2)) }
  })
}
