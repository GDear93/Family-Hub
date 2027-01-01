import type { Recipe } from '../../lib/types'

/** Tags offered when tagging a recipe; people can add their own too. */
export const SUGGESTED_TAGS = ['Quick', 'Veggie', 'Batch cook', 'Kid-friendly', 'Freezer', 'Slow cooker', 'Healthy', 'Treat', 'Breakfast', 'Pudding']

const STOP_WORDS = new Set(['and', 'with', 'the', 'a', 'an', 'of', 'in', 'recipe', 'recipes'])

function words(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[\s,]+/)
    .map((w) => w.trim())
    .filter((w) => w && !STOP_WORDS.has(w))
}

/** Very light singular/plural folding so "leeks" finds "leek" and vice versa. */
function stem(w: string): string {
  return w.length > 3 ? w.replace(/(es|s)$/, '') : w
}

/**
 * Finds recipes matching every word of `query` in the title, tags, ingredients or notes,
 * and carrying all `tags`. Title hits rank first.
 */
export function searchRecipes(recipes: Recipe[], query: string, tags: string[] = []): Recipe[] {
  const terms = words(query).map(stem)
  const wanted = tags.map((t) => t.toLowerCase())
  const scored: { recipe: Recipe; score: number }[] = []

  for (const recipe of recipes) {
    const recipeTags = recipe.tags.map((t) => t.toLowerCase())
    if (!wanted.every((t) => recipeTags.includes(t))) continue
    const fields: [string, number][] = [
      [recipe.title.toLowerCase(), 3],
      [recipeTags.join(' '), 2],
      [recipe.ingredients.map((i) => i.name.toLowerCase()).join(' '), 2],
      [(recipe.notes ?? '').toLowerCase(), 1],
    ]
    let score = 0
    let all = true
    for (const term of terms) {
      const hit = fields.filter(([text]) => text.includes(term))
      if (hit.length === 0) {
        all = false
        break
      }
      score += Math.max(...hit.map(([, weight]) => weight))
    }
    if (all) scored.push({ recipe, score })
  }

  return scored.sort((a, b) => b.score - a.score || a.recipe.title.localeCompare(b.recipe.title)).map((s) => s.recipe)
}

/** Every tag in use, most used first. */
export function tagsInUse(recipes: Recipe[]): string[] {
  const counts = new Map<string, { label: string; n: number }>()
  for (const r of recipes)
    for (const t of r.tags) {
      const key = t.toLowerCase()
      const c = counts.get(key)
      if (c) c.n += 1
      else counts.set(key, { label: t, n: 1 })
    }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).map((c) => c.label)
}

/** Tags shown as buttons, in this order. Every other tag lives in the "More tags" drop-down. */
export const KEY_TAGS = ['Under 15 min', 'Under 30 min', 'Chicken', 'Beef', 'Pork', 'Lamb', 'Fish', 'Prawns', 'Vegetarian', 'Rice', 'Pasta', 'Noodles', 'Potatoes']

const KEY_ORDER = new Map(KEY_TAGS.map((t, i) => [t.toLowerCase(), i]))

/** Splits tags into the key ones (in KEY_TAGS order) and the rest (alphabetical). */
export function splitTags(tags: string[]): { key: string[]; other: string[] } {
  const rank = (t: string) => KEY_ORDER.get(t.toLowerCase())
  return {
    key: tags.filter((t) => rank(t) !== undefined).sort((a, b) => rank(a)! - rank(b)!),
    other: tags.filter((t) => rank(t) === undefined).sort((a, b) => a.localeCompare(b)),
  }
}
