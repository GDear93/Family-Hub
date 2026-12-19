import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { RecipeForm } from './RecipeForm'

const fake = vi.hoisted(() => {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  const from = (table: string) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'single']) b[m] = (...args: unknown[]) => (calls.push({ table, method: m, args }), b)
    b.then = (resolve: (v: unknown) => void) => resolve({ data: table === 'recipes' ? { id: 'r1' } : null, error: null })
    return b
  }
  const invoke = vi.fn(async () => ({ data: { recipe: { title: 'Chilli con carne', servings: 6, ingredients: ['500g beef mince', '1 onion'], method: ['Brown the mince.', 'Simmer.'], sourceUrl: 'https://example.com/chilli' } }, error: null }))
  return { client: { from, functions: { invoke } }, calls, invoke }
})
vi.mock('../../lib/supabase', () => ({ supabase: fake.client, friendlyError: String }))

describe('RecipeForm', () => {
  it('imports a recipe from a link and saves parsed ingredients', async () => {
    const onDone = vi.fn()
    render(<RecipeForm householdId="h1" onDone={onDone} />)
    fireEvent.change(screen.getByLabelText(/Import from a recipe website/), { target: { value: 'https://example.com/chilli' } })
    fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    await waitFor(() => expect(screen.getByLabelText('Recipe')).toHaveValue('Chilli con carne'))
    expect(fake.invoke).toHaveBeenCalledWith('recipe-import', { body: { url: 'https://example.com/chilli' } })
    expect(screen.getByLabelText('Serves')).toHaveValue(6)

    fireEvent.click(screen.getByRole('button', { name: 'Add recipe' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('r1'))
    expect(fake.calls).toContainEqual({ table: 'recipes', method: 'insert', args: [{ household_id: 'h1', title: 'Chilli con carne', servings: 6, method: 'Brown the mince.\nSimmer.', notes: null, source_url: 'https://example.com/chilli', tags: [] }] })
    expect(fake.calls).toContainEqual({
      table: 'recipe_ingredients',
      method: 'insert',
      args: [[
        { household_id: 'h1', recipe_id: 'r1', sort: 0, quantity: 500, unit: 'g', name: 'beef mince' },
        { household_id: 'h1', recipe_id: 'r1', sort: 1, quantity: 1, unit: null, name: 'onion' },
      ]],
    })
  })
})

describe('RecipeForm tags', () => {
  it('saves suggested and custom tags', async () => {
    fake.calls.splice(0)
    const onDone = vi.fn()
    render(<RecipeForm householdId="h1" onDone={onDone} />)
    fireEvent.change(screen.getByLabelText('Recipe'), { target: { value: 'Fish pie' } })
    fireEvent.click(screen.getByRole('button', { name: 'Freezer' }))
    fireEvent.change(screen.getByLabelText('New tag'), { target: { value: 'Sunday tea' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add tag' }))
    expect(screen.getByRole('button', { name: 'Sunday tea' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Add recipe' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    const insert = fake.calls.find((c) => c.table === 'recipes' && c.method === 'insert')?.args[0] as { tags: string[] }
    expect(insert.tags).toEqual(['Freezer', 'Sunday tea'])
  })
})

describe('RecipeForm paste text', () => {
  it('sorts pasted text into the recipe fields', () => {
    render(<RecipeForm householdId="h1" onDone={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Paste text instead' }))
    fireEvent.change(screen.getByLabelText('Paste the recipe text'), { target: { value: 'Beef chilli\nServes 4\nIngredients\n500g beef mince\n1 onion\nMethod\nBrown the mince, add the onion and simmer for 30 mins.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sort into recipe' }))
    expect(screen.getByLabelText('Recipe')).toHaveValue('Beef chilli')
    expect(screen.getByLabelText('Serves')).toHaveValue(4)
    expect(screen.getByLabelText('Ingredients, one per line')).toHaveValue('500g beef mince\n1 onion')
    expect(screen.getByLabelText('Method, one step per line')).toHaveValue('Brown the mince, add the onion and simmer for 30 mins.')
  })
})
