import { describe, expect, it } from 'vitest'
import { newOnly, parseRecipeFile } from './recipeFile'

describe('parseRecipeFile', () => {
  it('reads a simple recipes file with ingredient lines and method steps', () => {
    const [r] = parseRecipeFile(
      JSON.stringify({
        recipes: [{ title: ' Chicken Traybake ', servings: 2, ingredients: ['400g chicken thighs', '2 red onions', 'olive oil'], method: ['Heat oven to 200°C.', 'Roast for 30 mins.'], tags: ['Gousto', 'quick'] }],
      }),
    )
    expect(r.title).toBe('Chicken Traybake')
    expect(r.servings).toBe(2)
    expect(r.method).toBe('1. Heat oven to 200°C.\n2. Roast for 30 mins.')
    expect(r.tags).toEqual(['Gousto', 'quick'])
    expect(r.ingredients[0]).toMatchObject({ quantity: 400, unit: 'g' })
    expect(r.ingredients).toHaveLength(3)
  })

  it("reads this app's own data export", () => {
    const exported = {
      exported_at: '2026-12-31T12:00:00Z',
      recipes: [{ id: 'r1', title: 'Chilli', servings: 4, method: 'Cook it.', notes: null, source_url: 'https://example.com/chilli', tags: [] }],
      recipe_ingredients: [
        { recipe_id: 'r1', sort: 1, quantity: 1, unit: 'tin', name: 'kidney beans' },
        { recipe_id: 'r1', sort: 0, quantity: 500, unit: 'g', name: 'beef mince' },
        { recipe_id: 'other', sort: 0, quantity: 1, unit: null, name: 'not this' },
      ],
    }
    const [r] = parseRecipeFile(JSON.stringify(exported))
    expect(r.source_url).toBe('https://example.com/chilli')
    expect(r.ingredients.map((i) => i.name)).toEqual(['beef mince', 'kidney beans'])
  })

  it('clamps values to what the database accepts and drops unusable entries', () => {
    const out = parseRecipeFile(JSON.stringify([{ title: 'x'.repeat(200), servings: 999, source_url: 'javascript:alert(1)', ingredients: [{ name: '' }, { name: 'salt', quantity: -1 }] }, { title: '' }, 'nonsense']))
    expect(out).toHaveLength(1)
    expect(out[0].title).toHaveLength(120)
    expect(out[0].servings).toBe(4)
    expect(out[0].source_url).toBeNull()
    expect(out[0].ingredients).toEqual([{ quantity: null, unit: null, name: 'salt' }])
  })

  it('explains files it cannot read', () => {
    expect(() => parseRecipeFile('not json')).toThrow("isn't valid JSON")
    expect(() => parseRecipeFile('{"lists": []}')).toThrow('no recipes')
    expect(() => parseRecipeFile(JSON.stringify({ recipes: Array.from({ length: 501 }, (_, i) => ({ title: `R${i}` })) }))).toThrow('more than 500')
  })
})

describe('newOnly', () => {
  it('skips recipes the household already has, and duplicates within the file', () => {
    const recipes = parseRecipeFile(JSON.stringify({ recipes: [{ title: 'Chilli' }, { title: 'Fish pie' }, { title: 'fish pie' }] }))
    const { add, skipped } = newOnly(recipes, [' chilli '])
    expect(add.map((r) => r.title)).toEqual(['Fish pie'])
    expect(skipped).toEqual(['Chilli', 'fish pie'])
  })
})
