import { describe, expect, it } from 'vitest'
import type { PlannedMeal, Recipe } from '../../lib/types'
import { shoppingSuggestions, suggestionsFromIngredients } from './shopping'

const recipe = (id: string, ingredients: [number | null, string | null, string][]): Recipe => ({
  id, title: id, servings: 4, method: null, notes: null, source_url: null, tags: [],
  ingredients: ingredients.map(([quantity, unit, name], sort) => ({ id: `${id}${sort}`, sort, quantity, unit, name })),
})
const meal = (recipe_id: string | null, note: string | null = null): PlannedMeal => ({ id: Math.random().toString(), date: '2026-12-21', slot: 'dinner', recipe_id, note })

describe('shoppingSuggestions', () => {
  it('merges the week and flags what is already on the list', () => {
    const recipes = [recipe('chilli', [[500, 'g', 'beef mince'], [1, null, 'onion'], [null, null, 'salt']]), recipe('bolognese', [[500, 'g', 'beef mince'], [2, null, 'onions']])]
    const out = shoppingSuggestions([meal('chilli'), meal('bolognese'), meal(null, 'Pizza night')], recipes, [{ id: 'a', text: 'Salt' }, { id: 'b', text: 'Milk' }])
    expect(out).toEqual([
      { text: '1kg beef mince', alreadyListed: false },
      { text: '3 onions', alreadyListed: false },
      { text: 'salt', alreadyListed: true },
    ])
  })
})

describe('suggestionsFromIngredients', () => {
  it('rounds countable items up but keeps weights exact', () => {
    const out = suggestionsFromIngredients([
      { quantity: 1.5, unit: null, name: 'onion' },
      { quantity: 1.5, unit: 'tin', name: 'chopped tomatoes' },
      { quantity: 750, unit: 'g', name: 'beef mince' },
      { quantity: 1.5, unit: 'tsp', name: 'chilli flakes' },
    ], [])
    expect(out.map((s) => s.text)).toEqual(['2 onion', '2 tins chopped tomatoes', '750g beef mince', '1½ tsp chilli flakes'])
  })
})

describe('adding to what is already on the list', () => {
  const add = (ings: [number | null, string | null, string][], listed: string[]) =>
    suggestionsFromIngredients(ings.map(([quantity, unit, name]) => ({ quantity, unit, name })), listed.map((text, i) => ({ id: `l${i}`, text })))

  it('adds amounts to a matching item instead of listing it twice', () => {
    expect(add([[200, 'g', 'chicken breast']], ['200g chicken breast', 'Milk'])).toEqual([{ text: '400g chicken breast', alreadyListed: false, mergeInto: { id: 'l0', text: '200g chicken breast' } }])
  })

  it('converts units and plurals when combining', () => {
    expect(add([[800, 'g', 'beef mince'], [1, null, 'onion']], ['500g beef mince', '2 onions']).map((s) => [s.text, s.mergeInto?.id])).toEqual([
      ['1.3kg beef mince', 'l0'],
      ['3 onions', 'l1'],
    ])
  })

  it("doesn't combine different units or items without amounts", () => {
    expect(add([[2, 'tbsp', 'olive oil'], [null, null, 'salt']], ['500ml olive oil', 'Salt'])).toEqual([
      { text: '2 tbsp olive oil', alreadyListed: true },
      { text: 'salt', alreadyListed: true },
    ])
  })
})
