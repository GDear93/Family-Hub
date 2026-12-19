import { describe, expect, it } from 'vitest'
import type { Recipe } from '../../lib/types'
import { searchRecipes, tagsInUse } from './search'

const r = (title: string, ingredients: string[], tags: string[] = [], notes: string | null = null): Recipe => ({
  id: title, title, servings: 4, method: null, notes, source_url: null, tags,
  ingredients: ingredients.map((name, sort) => ({ id: `${title}${sort}`, sort, quantity: null, unit: null, name })),
})

const recipes = [
  r('Chicken and leek pie', ['chicken thighs', 'leeks', 'puff pastry'], ['Batch cook', 'Freezer']),
  r('Leek and potato soup', ['leek', 'potatoes', 'stock'], ['Veggie', 'Quick']),
  r('Chilli con carne', ['beef mince', 'kidney beans'], ['Batch cook'], 'Arthur likes it mild'),
  r('Roast chicken', ['whole chicken', 'lemon'], []),
]

describe('searchRecipes', () => {
  it('matches title, ingredients and plural/singular', () => {
    expect(searchRecipes(recipes, 'leeks').map((x) => x.title)).toEqual(['Chicken and leek pie', 'Leek and potato soup'])
  })

  it('needs every word, across fields', () => {
    expect(searchRecipes(recipes, 'chicken pastry').map((x) => x.title)).toEqual(['Chicken and leek pie'])
  })

  it('ranks title matches first', () => {
    expect(searchRecipes(recipes, 'chicken').map((x) => x.title)).toEqual(['Chicken and leek pie', 'Roast chicken'])
  })

  it('searches tags and notes', () => {
    expect(searchRecipes(recipes, 'batch').map((x) => x.title)).toEqual(['Chicken and leek pie', 'Chilli con carne'])
    expect(searchRecipes(recipes, 'mild').map((x) => x.title)).toEqual(['Chilli con carne'])
  })

  it('filters by selected tags, case-insensitively', () => {
    expect(searchRecipes(recipes, '', ['batch cook', 'Freezer']).map((x) => x.title)).toEqual(['Chicken and leek pie'])
    expect(searchRecipes(recipes, 'soup', ['Batch cook'])).toEqual([])
  })

  it('returns everything for an empty search, alphabetically', () => {
    expect(searchRecipes(recipes, '  ').map((x) => x.title)).toEqual(['Chicken and leek pie', 'Chilli con carne', 'Leek and potato soup', 'Roast chicken'])
  })
})

describe('tagsInUse', () => {
  it('lists tags by how often they are used', () => {
    expect(tagsInUse(recipes)).toEqual(['Batch cook', 'Freezer', 'Quick', 'Veggie'])
  })
})
