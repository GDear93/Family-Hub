import { describe, expect, it } from 'vitest'
import { formatIngredient, formatQuantity, mergeIngredients, parseIngredient, scaleIngredient } from './ingredients'

describe('parseIngredient', () => {
  it.each([
    ['500g beef mince', { quantity: 500, unit: 'g', name: 'beef mince' }],
    ['1.5 kg potatoes', { quantity: 1.5, unit: 'kg', name: 'potatoes' }],
    ['2 tbsp olive oil', { quantity: 2, unit: 'tbsp', name: 'olive oil' }],
    ['1 1/2 cups plain flour', { quantity: 1.5, unit: 'cup', name: 'plain flour' }],
    ['½ tsp salt', { quantity: 0.5, unit: 'tsp', name: 'salt' }],
    ['3 eggs', { quantity: 3, unit: null, name: 'eggs' }],
    ['2 cloves of garlic, crushed', { quantity: 2, unit: 'clove', name: 'garlic, crushed' }],
    ['1 x 400g tin chopped tomatoes', { quantity: 1, unit: null, name: '400g tin chopped tomatoes' }],
    ['Salt and pepper', { quantity: null, unit: null, name: 'Salt and pepper' }],
    ['- 250ml milk', { quantity: 250, unit: 'ml', name: 'milk' }],
    ['1 large onion', { quantity: 1, unit: null, name: 'large onion' }],
  ])('%s', (line, expected) => {
    expect(parseIngredient(line)).toEqual(expected)
  })

  it('does not treat a lone word as a unit', () => {
    expect(parseIngredient('2 tins')).toEqual({ quantity: 2, unit: null, name: 'tins' })
  })
})

describe('formatting and scaling', () => {
  it('formats friendly quantities', () => {
    expect(formatQuantity(1.5)).toBe('1½')
    expect(formatQuantity(0.25)).toBe('¼')
    expect(formatQuantity(1 / 3)).toBe('⅓')
    expect(formatQuantity(250)).toBe('250')
    expect(formatQuantity(1.234)).toBe('1.23')
  })

  it('formats whole ingredients', () => {
    expect(formatIngredient({ quantity: 500, unit: 'g', name: 'beef mince' })).toBe('500g beef mince')
    expect(formatIngredient({ quantity: 2, unit: 'tbsp', name: 'olive oil' })).toBe('2 tbsp olive oil')
    expect(formatIngredient({ quantity: 3, unit: null, name: 'eggs' })).toBe('3 eggs')
    expect(formatIngredient({ quantity: null, unit: null, name: 'Salt' })).toBe('Salt')
    expect(formatIngredient({ quantity: 2, unit: 'clove', name: 'garlic' })).toBe('2 cloves garlic')
    expect(formatIngredient({ quantity: 2, unit: 'bunch', name: 'coriander' })).toBe('2 bunches coriander')
    expect(formatIngredient({ quantity: 1, unit: 'clove', name: 'garlic' })).toBe('1 clove garlic')
  })

  it('scales quantities and leaves "to taste" items alone', () => {
    expect(scaleIngredient({ quantity: 500, unit: 'g', name: 'mince' }, 1.5).quantity).toBe(750)
    expect(scaleIngredient({ quantity: null, unit: null, name: 'salt' }, 2).quantity).toBeNull()
  })
})

describe('mergeIngredients', () => {
  it('adds up the same thing across recipes, converting g/kg', () => {
    const merged = mergeIngredients([
      { quantity: 300, unit: 'g', name: 'chicken thighs' },
      { quantity: 0.8, unit: 'kg', name: 'Chicken thigh' },
      { quantity: 1, unit: null, name: 'onion, finely chopped' },
      { quantity: 2, unit: null, name: 'onions' },
      { quantity: null, unit: null, name: 'salt' },
      { quantity: null, unit: null, name: 'Salt' },
      { quantity: 1, unit: 'tbsp', name: 'olive oil' },
      { quantity: 100, unit: 'ml', name: 'olive oil' },
    ])
    expect(merged.map(formatIngredient)).toEqual(['1.1kg chicken thighs', '3 onions', 'salt', '1 tbsp olive oil', '100ml olive oil'])
  })
})
