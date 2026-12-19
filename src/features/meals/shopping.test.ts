import { describe, expect, it } from 'vitest'
import type { PlannedMeal, Recipe } from '../../lib/types'
import { shoppingSuggestions } from './shopping'

const recipe = (id: string, ingredients: [number | null, string | null, string][]): Recipe => ({
  id, title: id, servings: 4, method: null, notes: null, source_url: null,
  ingredients: ingredients.map(([quantity, unit, name], sort) => ({ id: `${id}${sort}`, sort, quantity, unit, name })),
})
const meal = (recipe_id: string | null, note: string | null = null): PlannedMeal => ({ id: Math.random().toString(), date: '2026-12-21', slot: 'dinner', recipe_id, note })

describe('shoppingSuggestions', () => {
  it('merges the week and flags what is already on the list', () => {
    const recipes = [recipe('chilli', [[500, 'g', 'beef mince'], [1, null, 'onion'], [null, null, 'salt']]), recipe('bolognese', [[500, 'g', 'beef mince'], [2, null, 'onions']])]
    const out = shoppingSuggestions([meal('chilli'), meal('bolognese'), meal(null, 'Pizza night')], recipes, ['Salt', 'Milk'])
    expect(out).toEqual([
      { text: '1kg beef mince', alreadyListed: false },
      { text: '3 onions', alreadyListed: false },
      { text: 'salt', alreadyListed: true },
    ])
  })
})
