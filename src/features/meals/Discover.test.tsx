import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Discover } from './Discover'

const fake = vi.hoisted(() => {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  const from = (table: string) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'single']) b[m] = (...args: unknown[]) => (calls.push({ table, method: m, args }), b)
    b.then = (resolve: (v: unknown) => void) => resolve({ data: table === 'recipes' ? { id: 'r9' } : null, error: null })
    return b
  }
  return { client: { from }, calls }
})
vi.mock('../../lib/supabase', () => ({ supabase: fake.client, friendlyError: String }))

const meal = { idMeal: '53155', strMeal: 'Spanish chicken pie', strCategory: 'Chicken', strArea: 'Spanish', strInstructions: 'step 1\r\nBoil the potatoes.', strMealThumb: 'https://img/x.jpg', strIngredient1: 'Potatoes', strMeasure1: '1 kg' }

function mockFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input)
    const meals = url.includes('list.php') ? [{ strCategory: 'Chicken' }] : url.includes('filter.php') ? [{ idMeal: '53155', strMeal: 'Spanish chicken pie', strMealThumb: 'https://img/x.jpg' }] : [meal]
    return new Response(JSON.stringify({ meals }), { status: 200 })
  })
}

describe('Discover', () => {
  afterEach(() => vi.restoreAllMocks())

  it('searches by ingredient, previews and saves into the recipe bank', async () => {
    const fetchMock = mockFetch()
    const onSaved = vi.fn()
    render(<Discover householdId="h1" savedRecipes={[]} onSaved={onSaved} />)
    fireEvent.change(screen.getByLabelText('Discover search'), { target: { value: 'Chicken Breast' } })
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))
    fireEvent.click(await screen.findByRole('button', { name: /Spanish chicken pie/ }))
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('filter.php?i=chicken_breast'))).toBe(true)

    fireEvent.click(await screen.findByRole('button', { name: 'Save to my recipes' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith('r9'))
    expect(fake.calls.find((c) => c.table === 'recipes' && c.method === 'insert')?.args[0]).toMatchObject({ household_id: 'h1', title: 'Spanish chicken pie', tags: ['Chicken', 'Spanish'], method: 'Boil the potatoes.', source_url: 'https://www.themealdb.com/meal/53155' })
    expect(fake.calls).toContainEqual({ table: 'recipe_ingredients', method: 'insert', args: [[{ household_id: 'h1', recipe_id: 'r9', sort: 0, quantity: 1, unit: 'kg', name: 'Potatoes' }]] })
  })

  it('shows recipes already saved', async () => {
    mockFetch()
    const saved = [{ id: 'r1', title: 'Spanish chicken pie', servings: 4, method: null, notes: null, source_url: 'https://www.themealdb.com/meal/53155', tags: [], ingredients: [] }]
    render(<Discover householdId="h1" savedRecipes={saved} onSaved={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }))
    expect(await screen.findByRole('button', { name: 'Saved ✓ Open in my recipes' })).toBeInTheDocument()
  })
})
