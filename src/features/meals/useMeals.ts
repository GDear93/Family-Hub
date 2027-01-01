import { unwrap, useLiveQuery } from '../../hooks/useLiveQuery'
import { supabase } from '../../lib/supabase'
import type { PlannedMeal, Recipe, RecipeIngredient } from '../../lib/types'

export interface MealsData {
  recipes: Recipe[]
  plan: PlannedMeal[]
}

/** All recipes (with ingredients) and the meal plan for `from`..`to`, kept live. */
export function useMeals(householdId: string | null | undefined, from: string, to: string) {
  return useLiveQuery<MealsData>(
    `meals:${from}:${to}`,
    householdId,
    ['recipes', 'recipe_ingredients', 'meal_plan'],
    async () => {
      if (!supabase || !householdId) return { recipes: [], plan: [] }
      const [recipes, plan] = await Promise.all([
        supabase.from('recipes').select('id, title, servings, method, notes, source_url, tags, recipe_ingredients(id, sort, quantity, unit, name)').eq('household_id', householdId).order('title'),
        supabase.from('meal_plan').select('id, date, slot, recipe_id, note').eq('household_id', householdId).gte('date', from).lte('date', to).order('created_at'),
      ])
      type Row = Omit<Recipe, 'ingredients'> & { recipe_ingredients: RecipeIngredient[] }
      return {
        recipes: (unwrap(recipes) as Row[]).map(({ recipe_ingredients, ...r }) => ({
          ...r,
          tags: r.tags ?? [],
          ingredients: [...recipe_ingredients].sort((a, b) => a.sort - b.sort).map((i) => ({ ...i, quantity: i.quantity === null ? null : Number(i.quantity) })),
        })),
        plan: unwrap(plan) as PlannedMeal[],
      }
    },
    { recipes: [], plan: [] },
  )
}

export interface TodayMeal {
  id: string
  slot: PlannedMeal['slot']
  title: string
}

/** Just today's planned meals, by name: the Today screen doesn't need the whole recipe bank. */
export function useTodayMeals(householdId: string | null | undefined, date: string) {
  return useLiveQuery<TodayMeal[]>(
    `today-meals:${date}`,
    householdId,
    ['recipes', 'meal_plan'],
    async () => {
      if (!supabase || !householdId) return []
      const res = await supabase.from('meal_plan').select('id, slot, note, recipes(title)').eq('household_id', householdId).eq('date', date).order('created_at')
      type Row = { id: string; slot: PlannedMeal['slot']; note: string | null; recipes: { title: string } | null }
      return (unwrap(res) as unknown as Row[]).map((m) => ({ id: m.id, slot: m.slot, title: m.recipes?.title ?? m.note ?? '' }))
    },
    [],
  )
}
