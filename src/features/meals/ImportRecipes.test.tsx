import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ImportRecipes } from './ImportRecipes'

const inserts = vi.hoisted(() => [] as { table: string; rows: unknown }[])
vi.mock('../../lib/supabase', () => {
  let n = 0
  const from = (table: string) => ({
    insert: (rows: unknown) => {
      inserts.push({ table, rows })
      const done = { error: null }
      return { select: () => ({ single: async () => ({ data: { id: `new-${++n}` }, error: null }) }), then: (res: (v: unknown) => void) => res(done) }
    },
    delete: () => ({ eq: async () => ({ error: null }) }),
  })
  return { supabase: { from }, friendlyError: (e: unknown) => String((e as { message?: string }).message ?? e) }
})

describe('ImportRecipes', () => {
  it('adds new recipes with their ingredients and reports the ones skipped', async () => {
    const onDone = vi.fn()
    render(<ImportRecipes householdId="h1" existingTitles={['Chilli']} onDone={onDone} />)
    const file = new File([JSON.stringify({ recipes: [{ title: 'Chilli' }, { title: 'Katsu curry', servings: 2, ingredients: ['2 chicken breasts'] }] })], 'recipes.json', { type: 'application/json' })
    fireEvent.change(screen.getByTestId('import-file'), { target: { files: [file] } })
    expect(await screen.findByText('Added 1 recipe. Skipped 1 you already have: Chilli.')).toBeInTheDocument()
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(inserts[0]).toMatchObject({ table: 'recipes', rows: { household_id: 'h1', title: 'Katsu curry', servings: 2 } })
    expect(inserts[1]).toMatchObject({ table: 'recipe_ingredients', rows: [{ household_id: 'h1', recipe_id: 'new-1', sort: 0, quantity: 2, name: 'chicken breasts' }] })
  })

  it('shows a clear error for the wrong kind of file', async () => {
    render(<ImportRecipes householdId="h1" existingTitles={[]} onDone={vi.fn()} />)
    fireEvent.change(screen.getByTestId('import-file'), { target: { files: [new File(['hello'], 'notes.txt')] } })
    expect(await screen.findByText(/isn't valid JSON/)).toBeInTheDocument()
  })
})
