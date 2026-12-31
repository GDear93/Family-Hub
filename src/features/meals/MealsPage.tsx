import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button, Card, ErrorText, SignInNeeded, TextField, PageHeader } from '../../components/ui'
import { useNow } from '../../hooks/useNow'
import { useHousehold } from '../../household/context'
import { ImportRecipes } from './ImportRecipes'
import { addDays } from '../../lib/recurrence'
import { friendlyError, supabase } from '../../lib/supabase'
import { HOUSEHOLD_TZ, todayInZone } from '../../lib/time'
import type { MealSlot, Recipe } from '../../lib/types'
import { fmt, startOfWeek } from '../calendar/dates'
import { useLists } from '../lists/useLists'
import { MealPlan } from './MealPlan'
import { SLOTS } from './slots'
import { RecipeForm } from './RecipeForm'
import { RecipeView } from './RecipeView'
import { shoppingSuggestions } from './shopping'
import { ShoppingPreview } from './ShoppingPreview'
import { useMeals } from './useMeals'
import { searchRecipes, tagsInUse } from './search'
import { Discover } from './Discover'
import { FindRecipes } from './FindRecipes'
import type { ImportedRecipe } from './importRecipe'

type Tab = 'plan' | 'recipes' | 'discover'

// TheMealDB Discover tab is hidden for now (George prefers other recipe sources). Set to true to bring it back.
const SHOW_DISCOVER = false
const TABS: [Tab, string][] = [['plan', 'Meal plan'], ['recipes', 'Recipes'], ...(SHOW_DISCOVER ? ([['discover', 'Discover']] as [Tab, string][]) : [])]

function PlanRecipe({ householdId, recipe, today, onDone }: { householdId: string; recipe: Recipe; today: string; onDone: () => void }) {
  const [date, setDate] = useState(today)
  const [slot, setSlot] = useState<MealSlot>('dinner')
  const [error, setError] = useState<string | null>(null)
  async function save() {
    if (!supabase) return
    const { error } = await supabase.from('meal_plan').insert({ household_id: householdId, date, slot, recipe_id: recipe.id })
    if (error) setError(friendlyError(error))
    else onDone()
  }
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField id="plan-date" label="Day" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <div>
          <label htmlFor="plan-slot" className="block text-sm font-medium text-slate-700 night:text-slate-300">
            Meal
          </label>
          <select id="plan-slot" className="mt-1 min-h-11 w-full rounded-control border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900" value={slot} onChange={(e) => setSlot(e.target.value as MealSlot)}>
            {SLOTS.map((s) => (
              <option key={s.slot} value={s.slot}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <Button onClick={() => void save()} disabled={!date}>
          Add to plan
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

export function MealsPage() {
  const { household } = useHousehold()
  const tz = household?.timezone ?? HOUSEHOLD_TZ
  const today = todayInZone(useNow(60_000), tz)
  const [tab, setTab] = useState<Tab>('plan')
  const [weekStart, setWeekStart] = useState(() => startOfWeek(today))
  const { data, error, refresh } = useMeals(household?.id, weekStart, addDays(weekStart, 6))
  const lists = useLists(household?.id)
  const [viewing, setViewing] = useState<string | null>(null)
  const [editing, setEditing] = useState<Recipe | 'new' | null>(null)
  const [imported, setImported] = useState<ImportedRecipe | null>(null)
  const [finding, setFinding] = useState(false)
  const [planning, setPlanning] = useState<Recipe | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [search, setSearch] = useState('')
  const [tagFilter, setTagFilter] = useState<string[]>([])
  const [notice, setNotice] = useState<string | null>(null)

  const shopping = lists.data.lists.find((l) => l.kind === 'shopping') ?? null
  const currentItems = useMemo(() => (shopping ? lists.data.items.filter((i) => i.list_id === shopping.id && !i.done).map((i) => ({ id: i.id, text: i.text })) : []), [lists.data.items, shopping])
  const suggestions = useMemo(() => shoppingSuggestions(data.plan, data.recipes, currentItems), [data.plan, data.recipes, currentItems])

  if (!household || !supabase) return <SignInNeeded title="Meals" />

  const recipe = data.recipes.find((r) => r.id === viewing) ?? null
  const filtered = searchRecipes(data.recipes, search, tagFilter)
  const allTags = tagsInUse(data.recipes)
  const openRecipe = (id: string) => {
    setTab('recipes')
    setEditing(null)
    setViewing(id)
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 md:p-8">
      <PageHeader title="Meals" section="meals">
        <div role="tablist" aria-label="Meals" className="flex rounded-full bg-slate-200/70 p-1 night:bg-slate-800">
          {TABS.map(([t, label]) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-10 rounded-full px-4 text-sm font-semibold transition-colors ${tab === t ? 'bg-surface text-slate-900 shadow-sm night:bg-slate-700 night:text-white' : 'text-slate-600 night:text-slate-400'}`}>
              {label}
            </button>
          ))}
        </div>
      </PageHeader>
      <ErrorText>{error}</ErrorText>
      {notice && (
        <p role="status" className="rounded-control bg-green-50 p-3 text-green-900">
          {notice}
        </p>
      )}

      {tab === 'plan' && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" className="w-11 px-0" aria-label="Previous week" onClick={() => setWeekStart((w) => addDays(w, -7))}>
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </Button>
            <Button variant="secondary" onClick={() => setWeekStart(startOfWeek(today))}>
              This week
            </Button>
            <Button variant="secondary" className="w-11 px-0" aria-label="Next week" onClick={() => setWeekStart((w) => addDays(w, 7))}>
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </Button>
            <h2 className="ml-2 mr-auto text-xl font-semibold">Week of {fmt(weekStart, { day: 'numeric', month: 'long' })}</h2>
            {!previewing && (
              <Button onClick={() => { setNotice(null); setPreviewing(true) }}>Add ingredients to Shopping</Button>
            )}
          </div>
          {previewing && (
            <Card title="This week’s ingredients">
              <ShoppingPreview
                key={weekStart}
                householdId={household.id}
                shoppingListId={shopping?.id ?? null}
                suggestions={suggestions}
                onDone={(added) => {
                  setPreviewing(false)
                  if (added) setNotice(`Added ${added} item${added === 1 ? '' : 's'} to the shopping list.`)
                  void lists.refresh()
                }}
              />
            </Card>
          )}
          <MealPlan householdId={household.id} weekStart={weekStart} today={today} plan={data.plan} recipes={data.recipes} onChanged={refresh} onOpenRecipe={openRecipe} />
        </>
      )}

      {SHOW_DISCOVER && tab === 'discover' && (
        <Discover
          householdId={household.id}
          savedRecipes={data.recipes}
          onSaved={(id) => {
            void refresh().then(() => openRecipe(id))
          }}
        />
      )}

      {tab === 'recipes' && (
        <>
          {editing ? (
            <Card title={editing === 'new' ? (imported ? 'Imported recipe' : 'New recipe') : 'Edit recipe'}>
              <RecipeForm
                key={editing === 'new' ? `new:${imported?.sourceUrl ?? ''}` : editing.id}
                householdId={household.id}
                recipe={editing === 'new' ? undefined : editing}
                imported={editing === 'new' ? (imported ?? undefined) : undefined}
                onDone={(id) => {
                  setEditing(null)
                  setImported(null)
                  if (id) setViewing(id)
                  void refresh()
                }}
              />
            </Card>
          ) : recipe ? (
            <Card>
              <button type="button" className="mb-2 min-h-11 text-brand-600" onClick={() => { setViewing(null); setPlanning(null) }}>
                ‹ All recipes
              </button>
              <h2 className="text-2xl font-semibold">{recipe.title}</h2>
              <div className="mt-4">
                {planning ? (
                  <PlanRecipe householdId={household.id} recipe={recipe} today={today} onDone={() => { setPlanning(null); void refresh() }} />
                ) : (
                  <RecipeView
                    key={recipe.id}
                    recipe={recipe}
                    householdId={household.id}
                    shoppingListId={shopping?.id ?? null}
                    currentItems={currentItems}
                    onEdit={() => setEditing(recipe)}
                    onDeleted={() => { setViewing(null); void refresh() }}
                    onPlan={() => setPlanning(recipe)}
                    onAddedToShopping={(n) => {
                      if (n) setNotice(`Added ${n} item${n === 1 ? '' : 's'} to the shopping list.`)
                      void lists.refresh()
                    }}
                  />
                )}
              </div>
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <input aria-label="Search recipes" type="search" placeholder="Search by name, ingredient or tag" className="block min-h-11 min-w-0 flex-1 rounded-control border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900" value={search} onChange={(e) => setSearch(e.target.value)} />
                <Button variant="secondary" onClick={() => setFinding((f) => !f)} aria-expanded={finding}>
                  Find recipes
                </Button>
                <ImportRecipes householdId={household.id} existingTitles={data.recipes.map((r) => r.title)} onDone={() => void refresh()} />
                <Button onClick={() => setEditing('new')}>New recipe</Button>
              </div>
              {finding && (
                <Card title="Find recipes online">
                  <FindRecipes
                    onImported={(r) => {
                      setImported(r)
                      setFinding(false)
                      setEditing('new')
                    }}
                  />
                </Card>
              )}
              {allTags.length > 0 && (
                <div className="flex flex-wrap gap-2" aria-label="Filter by tag">
                  {allTags.map((t) => {
                    const on = tagFilter.includes(t)
                    return (
                      <button key={t} type="button" aria-pressed={on} onClick={() => setTagFilter((f) => (on ? f.filter((x) => x !== t) : [...f, t]))} className={`min-h-10 rounded-full px-3 text-sm font-medium ${on ? 'bg-brand-800 text-white' : 'bg-surface text-slate-700 ring-1 ring-slate-300 night:bg-slate-900 night:text-slate-300 night:ring-slate-700'}`}>
                        {t}
                      </button>
                    )
                  })}
                  {tagFilter.length > 0 && (
                    <button type="button" className="min-h-10 px-2 text-sm text-brand-600 underline" onClick={() => setTagFilter([])}>
                      Clear
                    </button>
                  )}
                </div>
              )}
              {data.recipes.length > 0 && (search.trim() || tagFilter.length > 0) && (
                <p className="text-sm text-slate-500" aria-live="polite">
                  {filtered.length === 0 ? 'No recipes match. Try fewer words or tags.' : `${filtered.length} recipe${filtered.length === 1 ? '' : 's'}`}
                </p>
              )}
              {data.recipes.length === 0 ? (
                <p className="rounded-card bg-surface p-6 text-center text-slate-500 ring-1 ring-slate-200 night:bg-slate-900 night:ring-slate-800">No recipes yet. Add one, or paste a link from a recipe website.</p>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {filtered.map((r) => (
                    <li key={r.id}>
                      <button type="button" onClick={() => setViewing(r.id)} className="flex min-h-16 w-full flex-col items-start rounded-card bg-surface p-4 text-left ring-1 ring-slate-200 night:bg-slate-900 night:ring-slate-800">
                        <span className="text-lg font-medium">{r.title}</span>
                        <span className="text-sm text-slate-500">
                          Serves {r.servings} · {r.ingredients.length} ingredient{r.ingredients.length === 1 ? '' : 's'}
                        </span>
                        {r.tags.length > 0 && (
                          <span className="mt-1.5 flex flex-wrap gap-1">
                            {r.tags.map((t) => (
                              <span key={t} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 night:bg-slate-800 night:text-slate-300">
                                {t}
                              </span>
                            ))}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
