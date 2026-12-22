import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FindRecipes } from './FindRecipes'
import { linkIn } from './importRecipe'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { functions: { invoke } }, friendlyError: String }))

const recipe = { title: 'Chicken traybake', servings: 4, ingredients: ['8 chicken thighs'], method: ['Roast.'], sourceUrl: 'https://www.bbcgoodfood.com/recipes/x' }

describe('FindRecipes', () => {
  afterEach(() => vi.restoreAllMocks())

  it('links each site to a search for what you typed', () => {
    render(<FindRecipes onImported={vi.fn()} />)
    expect(screen.getByText('BBC Good Food')).not.toHaveAttribute('href')
    fireEvent.change(screen.getByLabelText('1. What do you fancy?'), { target: { value: 'chicken traybake' } })
    expect(screen.getByRole('link', { name: 'BBC Good Food' })).toHaveAttribute('href', 'https://www.bbcgoodfood.com/search?q=chicken%20traybake')
    expect(screen.getByRole('link', { name: 'Google' })).toHaveAttribute('href', 'https://www.google.com/search?q=chicken%20traybake%20recipe')
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })

  it('imports as soon as a link is pasted', async () => {
    invoke.mockResolvedValue({ data: { recipe }, error: null })
    const onImported = vi.fn()
    render(<FindRecipes onImported={onImported} />)
    fireEvent.paste(screen.getByLabelText(/paste the link here/), { clipboardData: { getData: () => 'Chicken traybake | BBC Good Food https://www.bbcgoodfood.com/recipes/x' } })
    await waitFor(() => expect(onImported).toHaveBeenCalledWith(recipe))
    expect(invoke).toHaveBeenCalledWith('recipe-import', { body: { url: 'https://www.bbcgoodfood.com/recipes/x' } })
  })
})

describe('linkIn', () => {
  it('finds the link in copied text', () => {
    expect(linkIn('See https://example.com/recipes/pie.')).toBe('https://example.com/recipes/pie')
    expect(linkIn('no link')).toBeNull()
  })
})
