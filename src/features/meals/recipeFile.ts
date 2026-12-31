import { parseIngredient, type Ingredient } from '../../lib/ingredients'

/** A recipe read from an import file, checked against the database's limits. */
export interface FileRecipe {
  title: string
  servings: number
  method: string | null
  notes: string | null
  source_url: string | null
  tags: string[]
  ingredients: Ingredient[]
}

export const MAX_FILE_BYTES = 2_000_000
export const MAX_RECIPES = 500

type Raw = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

function toIngredient(v: unknown): Ingredient | null {
  if (typeof v === 'string') return v.trim() ? parseIngredient(v.trim()) : null
  if (v && typeof v === 'object') {
    const o = v as Raw
    const name = str(o.name)
    if (!name) return null
    const q = typeof o.quantity === 'number' ? o.quantity : typeof o.quantity === 'string' && o.quantity.trim() ? Number(o.quantity) : null
    const unit = str(o.unit) || null
    return { quantity: q !== null && Number.isFinite(q) && q > 0 && q < 100000 ? q : null, unit: unit && unit.length <= 20 ? unit : null, name: name.slice(0, 200) }
  }
  return null
}

function toRecipe(o: Raw, ingredients: unknown[]): FileRecipe | null {
  const title = str(o.title).slice(0, 120)
  if (!title) return null
  const servings = Math.round(Number(o.servings))
  const method = Array.isArray(o.method)
    ? o.method.map(str).filter(Boolean).map((step, i) => `${i + 1}. ${step}`).join('\n')
    : str(o.method)
  const source = str(o.source_url ?? o.sourceUrl)
  const tags = Array.isArray(o.tags) ? o.tags.map(str).filter(Boolean).slice(0, 20) : []
  return {
    title,
    servings: servings >= 1 && servings <= 50 ? servings : 4,
    method: method ? method.slice(0, 20000) : null,
    notes: str(o.notes).slice(0, 2000) || null,
    source_url: /^https?:\/\//i.test(source) && source.length <= 2000 ? source : null,
    tags: tags.join(',').length <= 400 ? tags : [],
    ingredients: ingredients.map(toIngredient).filter((i): i is Ingredient => i !== null).slice(0, 200),
  }
}

/**
 * Reads a recipes file: either this app's own "Download our data" export (recipes plus a
 * separate recipe_ingredients list) or a simple file of recipes with their ingredients inside,
 * as lines ("200g chicken breast") or as {quantity, unit, name}.
 */
export function parseRecipeFile(text: string): FileRecipe[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("That file isn't a recipes file (it isn't valid JSON).")
  }
  const root = (Array.isArray(data) ? { recipes: data } : data) as Raw
  const recipes = Array.isArray(root?.recipes) ? (root.recipes as Raw[]) : null
  if (!recipes) throw new Error('That file has no recipes in it.')
  if (recipes.length > MAX_RECIPES) throw new Error(`That file has more than ${MAX_RECIPES} recipes. Split it into smaller files.`)
  const separate = Array.isArray(root.recipe_ingredients) ? (root.recipe_ingredients as Raw[]) : null
  return recipes
    .map((r) => {
      const ings = separate
        ? separate.filter((i) => i.recipe_id === r.id).sort((a, b) => Number(a.sort ?? 0) - Number(b.sort ?? 0))
        : Array.isArray(r.ingredients) ? r.ingredients : []
      return r && typeof r === 'object' ? toRecipe(r, ings) : null
    })
    .filter((r): r is FileRecipe => r !== null)
}

/** Splits recipes into ones to add and ones whose title the household already has. */
export function newOnly(recipes: FileRecipe[], existingTitles: string[]): { add: FileRecipe[]; skipped: string[] } {
  const seen = new Set(existingTitles.map((t) => t.trim().toLowerCase()))
  const add: FileRecipe[] = []
  const skipped: string[] = []
  for (const r of recipes) {
    const key = r.title.toLowerCase()
    if (seen.has(key)) skipped.push(r.title)
    else {
      seen.add(key)
      add.push(r)
    }
  }
  return { add, skipped }
}
