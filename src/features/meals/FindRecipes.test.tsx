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
    expect(screen.getByRole('link', { name: 'Waitrose' }).getAttribute('href')).toContain('site%3Awaitrose.com')
  })

  it('imports the link on the clipboard', async () => {
    Object.assign(navigator, { clipboard: { readText: vi.fn().mockResolvedValue('Chicken traybake | BBC Good Food https://www.bbcgoodfood.com/recipes/x') } })
    invoke.mockResolvedValue({ data: { recipe }, error: null })
    const onImported = vi.fn()
    render(<FindRecipes onImported={onImported} />)
    fireEvent.click(screen.getByRole('button', { name: 'Paste link' }))
    await waitFor(() => expect(onImported).toHaveBeenCalledWith(recipe))
    expect(invoke).toHaveBeenCalledWith('recipe-import', { body: { url: 'https://www.bbcgoodfood.com/recipes/x' } })
  })

  it('falls back to a box when the clipboard is blocked', async () => {
    Object.assign(navigator, { clipboard: { readText: vi.fn().mockRejectedValue(new Error('denied')) } })
    render(<FindRecipes onImported={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Paste link' }))
    expect(await screen.findByLabelText('Recipe link')).toBeInTheDocument()
  })
})

describe('linkIn', () => {
  it('finds the link in copied text', () => {
    expect(linkIn('See https://example.com/recipes/pie.')).toBe('https://example.com/recipes/pie')
    expect(linkIn('no link')).toBeNull()
  })
})
