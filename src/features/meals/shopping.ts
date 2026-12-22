import { formatIngredient, mergeIngredients, parseIngredient, type Ingredient } from '../../lib/ingredients'
import type { PlannedMeal, Recipe } from '../../lib/types'

/** An unticked item already on the shopping list. */
export interface ListedItem {
  id: string
  text: string
}

export interface ShoppingSuggestion {
  /** What the list will say after adding: for a merge, the new combined amount. */
  text: string
  /** Already on the shopping list without an amount to add to, so unticked by default. */
  alreadyListed: boolean
  /** The same thing is already on the list with an amount: adding updates that item instead. */
  mergeInto?: ListedItem
}

// You can't buy half an onion or half a tin: round countable things up.
const COUNTABLE = new Set([null, 'clove', 'tin', 'pack', 'bunch', 'slice', 'handful'])
const roundUp = (i: Ingredient): Ingredient => (i.quantity !== null && COUNTABLE.has(i.unit) ? { ...i, quantity: Math.ceil(i.quantity - 1e-9) } : i)

/** Merged ingredients for the planned recipes, combined with what's already on the shopping list. */
export function shoppingSuggestions(plan: PlannedMeal[], recipes: Recipe[], listed: ListedItem[]): ShoppingSuggestion[] {
  return suggestionsFromIngredients(plan.flatMap((m) => recipes.find((r) => r.id === m.recipe_id)?.ingredients ?? []), listed)
}

/**
 * Merged shopping suggestions for any set of ingredients (e.g. one recipe, scaled). Where the
 * same thing is already on the list with an amount in a compatible unit ("200g chicken"), the
 * suggestion adds to it ("400g chicken") rather than listing it twice.
 */
export function suggestionsFromIngredients(ingredients: Ingredient[], listed: ListedItem[]): ShoppingSuggestion[] {
  const parsed = listed.map((l) => ({ item: l, ing: parseIngredient(l.text) }))
  const used = new Set<string>()
  return mergeIngredients(ingredients).map((merged) => {
    const i = roundUp(merged)
    if (i.quantity !== null) {
      const match = parsed.find((p) => !used.has(p.item.id) && p.ing.quantity !== null && mergeIngredients([p.ing, i]).length === 1)
      if (match) {
        used.add(match.item.id)
        const combined = roundUp(mergeIngredients([match.ing, i])[0])
        return { text: formatIngredient(combined), alreadyListed: false, mergeInto: match.item }
      }
    }
    const name = i.name.toLowerCase().replace(/,.*$/, '').trim()
    const texts = listed.map((l) => l.text.toLowerCase())
    return { text: formatIngredient(i), alreadyListed: texts.some((t) => t.includes(name) || (name.includes(t) && t.length > 2)) }
  })
}
