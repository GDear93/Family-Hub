import { useState, type FormEvent } from 'react'
import { Button, ErrorText } from '../../components/ui'
import { addDays } from '../../lib/recurrence'
import { friendlyError, supabase } from '../../lib/supabase'
import type { MealSlot, PlannedMeal, Recipe } from '../../lib/types'
import { fmt } from '../calendar/dates'
import { SLOTS } from './slots'

/** Type to search saved recipes, or add what you typed as a note. */
function MealPicker({ recipes, onPick, onCancel }: { recipes: Recipe[]; onPick: (choice: { recipeId?: string; note?: string }) => void; onCancel: () => void }) {
  const [text, setText] = useState('')
  const q = text.trim().toLowerCase()
  const matches = (q ? recipes.filter((r) => r.title.toLowerCase().includes(q)) : recipes).slice(0, 6)

  function submit(e: FormEvent) {
    e.preventDefault()
    const exact = recipes.find((r) => r.title.toLowerCase() === q)
    if (exact) onPick({ recipeId: exact.id })
    else if (q) onPick({ note: text.trim().slice(0, 120) })
  }

  return (
    <form onSubmit={submit} className="mt-2 space-y-2 rounded-control bg-slate-100 p-2 night:bg-slate-800">
      <input autoFocus aria-label="Meal" placeholder="Search recipes or type a meal" className="block min-h-11 w-full rounded-lg border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900" value={text} onChange={(e) => setText(e.target.value)} maxLength={120} />
      <div className="flex flex-wrap gap-1.5">
        {matches.map((r) => (
          <button key={r.id} type="button" className="min-h-11 rounded-full bg-surface px-3 text-sm ring-1 ring-slate-300 night:bg-slate-900 night:ring-slate-700" onClick={() => onPick({ recipeId: r.id })}>
            {r.title}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        {q && !recipes.some((r) => r.title.toLowerCase() === q) && <Button type="submit">Add “{text.trim()}”</Button>}
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

/** Monday–Sunday meal plan with breakfast, lunch and dinner for each day. */
export function MealPlan({ householdId, weekStart, today, plan, recipes, onChanged, onOpenRecipe }: {
  householdId: string
  weekStart: string
  today: string
  plan: PlannedMeal[]
  recipes: Recipe[]
  onChanged: () => Promise<void>
  onOpenRecipe: (id: string) => void
}) {
  const [picking, setPicking] = useState<{ date: string; slot: MealSlot } | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function add(date: string, slot: MealSlot, choice: { recipeId?: string; note?: string }) {
    if (!supabase) return
    setPicking(null)
    const { error } = await supabase.from('meal_plan').insert({ household_id: householdId, date, slot, recipe_id: choice.recipeId ?? null, note: choice.note ?? null })
    if (error) setError(friendlyError(error))
    await onChanged()
  }

  async function remove(id: string) {
    if (!supabase) return
    const { error } = await supabase.from('meal_plan').delete().eq('id', id)
    if (error) setError(friendlyError(error))
    await onChanged()
  }

  return (
    <div className="space-y-3">
      <ErrorText>{error}</ErrorText>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((date) => (
          <section key={date} aria-label={fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })} className={`rounded-card p-3 ring-1 ${date === today ? 'bg-brand-50 ring-brand-600 night:bg-slate-900' : 'bg-surface ring-slate-200 night:bg-slate-900 night:ring-slate-800'}`}>
            <h3 className="font-semibold">
              {fmt(date, { weekday: 'long' })} <span className="font-normal text-slate-500">{fmt(date, { day: 'numeric', month: 'short' })}</span>
            </h3>
            <div className="mt-2 space-y-2">
              {SLOTS.map(({ slot, label }) => {
                const meals = plan.filter((m) => m.date === date && m.slot === slot)
                const open = picking?.date === date && picking.slot === slot
                return (
                  <div key={slot}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="w-20 shrink-0 text-xs font-semibold uppercase text-slate-500">{label}</span>
                      {meals.map((m) => {
                        const recipe = recipes.find((r) => r.id === m.recipe_id)
                        const title = recipe?.title ?? m.note ?? ''
                        return (
                          <span key={m.id} className="flex items-center rounded-full bg-slate-100 night:bg-slate-800">
                            {recipe ? (
                              <button type="button" className="min-h-9 pl-3 pr-1 text-sm font-medium text-brand-800 night:text-slate-100" onClick={() => onOpenRecipe(recipe.id)}>
                                {title}
                              </button>
                            ) : (
                              <span className="pl-3 pr-1 text-sm">{title}</span>
                            )}
                            <button type="button" aria-label={`Remove ${title}`} className="flex h-9 w-9 items-center justify-center text-slate-500" onClick={() => void remove(m.id)}>
                              ×
                            </button>
                          </span>
                        )
                      })}
                      {!open && (
                        <button type="button" aria-label={`Add ${label.toLowerCase()} on ${fmt(date, { weekday: 'long' })}`} className="min-h-9 rounded-full px-3 text-sm text-slate-500 ring-1 ring-dashed ring-slate-300 night:ring-slate-700" onClick={() => setPicking({ date, slot })}>
                          + Add
                        </button>
                      )}
                    </div>
                    {open && <MealPicker recipes={recipes} onPick={(c) => void add(date, slot, c)} onCancel={() => setPicking(null)} />}
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
