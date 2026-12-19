import { parseIngredient, type Ingredient } from './ingredients'

/**
 * TheMealDB (https://www.themealdb.com): a free recipe database built for apps.
 * The shared test key "1" is for development and personal projects; a public release
 * (e.g. an app store) needs a supporter key. Credit TheMealDB wherever its recipes show.
 * Responses allow cross-origin requests, so the browser calls it directly.
 */
const BASE = 'https://www.themealdb.com/api/json/v1/1'

export interface MealSummary {
  id: string
  title: string
  thumb: string
}

export interface MealDetail extends MealSummary {
  category: string | null
  area: string | null
  tags: string[]
  ingredients: Ingredient[]
  method: string[]
  sourceUrl: string
}

type RawMeal = Record<string, string | null | undefined>

async function get(path: string): Promise<RawMeal[]> {
  const res = await fetch(`${BASE}/${path}`)
  if (!res.ok) throw new Error(`TheMealDB is unavailable right now (${res.status}).`)
  const body = (await res.json()) as { meals: RawMeal[] | null | string }
  return Array.isArray(body.meals) ? body.meals : []
}

const summary = (m: RawMeal): MealSummary => ({ id: String(m.idMeal), title: String(m.strMeal ?? '').trim(), thumb: String(m.strMealThumb ?? '') })

/** "2 sliced" + "Onion" → 2 onion, sliced; "1 kg" + "Potatoes" → 1 kg potatoes; "To taste" + "Salt" → Salt (to taste). */
export function combineMeasure(measure: string, ingredient: string): Ingredient {
  const name = ingredient.trim()
  const m = measure.trim()
  if (!m) return { quantity: null, unit: null, name }
  const parsed = parseIngredient(`${m} ${name}`)
  if (parsed.quantity === null) return { quantity: null, unit: null, name: `${name} (${m.toLowerCase()})` }
  if (parsed.unit) return parsed
  // Number without a unit: anything after the number in the measure is preparation.
  const rest = parseIngredient(`${m} __`).name.replace(/__$/, '').trim()
  return { quantity: parsed.quantity, unit: null, name: rest ? `${name}, ${rest.toLowerCase()}` : name }
}

export function toDetail(m: RawMeal): MealDetail {
  const ingredients: Ingredient[] = []
  for (let i = 1; i <= 20; i++) {
    const ingredient = (m[`strIngredient${i}`] ?? '').trim()
    if (ingredient) ingredients.push(combineMeasure(m[`strMeasure${i}`] ?? '', ingredient))
  }
  const method = String(m.strInstructions ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && !/^(step\s*)?\d+[.:)]?$/i.test(s))
  const category = m.strCategory?.trim() || null
  const area = m.strArea?.trim() || m.strCountry?.trim() || null
  const extraTags = (m.strTags ?? '').split(',').map((t) => t.trim()).filter(Boolean)
  return {
    ...summary(m),
    category,
    area,
    tags: [...new Set([category, area, ...extraTags].filter((t): t is string => Boolean(t)))].slice(0, 10),
    ingredients,
    method,
    sourceUrl: m.strSource?.trim() && /^https?:\/\//i.test(m.strSource.trim()) ? m.strSource.trim() : `https://www.themealdb.com/meal/${m.idMeal}`,
  }
}

export const mealdb = {
  searchByName: async (q: string) => (await get(`search.php?s=${encodeURIComponent(q.trim())}`)).map(summary),
  searchByIngredient: async (q: string) => (await get(`filter.php?i=${encodeURIComponent(q.trim().toLowerCase().replace(/\s+/g, '_'))}`)).map(summary),
  byCategory: async (c: string) => (await get(`filter.php?c=${encodeURIComponent(c)}`)).map(summary),
  categories: async () => (await get('list.php?c=list')).map((m) => String(m.strCategory)),
  random: async () => (await get('random.php')).map(toDetail)[0] ?? null,
  lookup: async (id: string) => (await get(`lookup.php?i=${encodeURIComponent(id)}`)).map(toDetail)[0] ?? null,
}
