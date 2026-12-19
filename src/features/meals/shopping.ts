import { formatIngredient, mergeIngredients } from '../../lib/ingredients'
import type { PlannedMeal, Recipe } from '../../lib/types'

export interface ShoppingSuggestion {
  text: string
  /** Already on the shopping list (not ticked), so unticked by default. */
  alreadyListed: boolean
}

/** Merged ingredients for the planned recipes, flagging what's already on the shopping list. */
export function shoppingSuggestions(plan: PlannedMeal[], recipes: Recipe[], currentItems: string[]): ShoppingSuggestion[] {
  const ingredients = plan.flatMap((m) => recipes.find((r) => r.id === m.recipe_id)?.ingredients ?? [])
  const listed = currentItems.map((t) => t.toLowerCase())
  return mergeIngredients(ingredients).map((i) => {
    const name = i.name.toLowerCase().replace(/,.*$/, '').trim()
    return { text: formatIngredient(i), alreadyListed: listed.some((t) => t.includes(name) || (name.includes(t) && t.length > 2)) }
  })
}
