import { describe, expect, it } from 'vitest'
import { combineMeasure, toDetail } from './mealdb'

describe('combineMeasure', () => {
  it.each([
    ['1 kg', 'Potatoes', { quantity: 1, unit: 'kg', name: 'Potatoes' }],
    ['3 tsp', 'Paprika', { quantity: 3, unit: 'tsp', name: 'Paprika' }],
    ['2 sliced', 'Onion', { quantity: 2, unit: null, name: 'Onion, sliced' }],
    ['2 cloves minced', 'Garlic', { quantity: 2, unit: 'clove', name: 'minced Garlic' }],
    ['To taste', 'Salt', { quantity: null, unit: null, name: 'Salt (to taste)' }],
    ['', 'Chicken', { quantity: null, unit: null, name: 'Chicken' }],
    ['400g', 'Tinned Tomatos', { quantity: 400, unit: 'g', name: 'Tinned Tomatos' }],
  ])('%s + %s', (measure, ingredient, expected) => {
    expect(combineMeasure(measure, ingredient)).toEqual(expected)
  })
})

describe('toDetail', () => {
  it('maps a meal, dropping step labels and blank ingredients', () => {
    const d = toDetail({
      idMeal: '53155', strMeal: 'Spanish chicken pie', strCategory: 'Chicken', strArea: 'Spanish', strTags: 'Pie,Bake',
      strInstructions: 'step 1\r\nHeat oven to 200C.\r\n\r\nstep 2\r\nFry the onions.', strMealThumb: 'https://x/img.jpg', strSource: '',
      strIngredient1: 'Potatoes', strMeasure1: '1 kg', strIngredient2: '', strMeasure2: '',
    })
    expect(d).toMatchObject({
      id: '53155', title: 'Spanish chicken pie', tags: ['Chicken', 'Spanish', 'Pie', 'Bake'],
      method: ['Heat oven to 200C.', 'Fry the onions.'], ingredients: [{ quantity: 1, unit: 'kg', name: 'Potatoes' }],
      sourceUrl: 'https://www.themealdb.com/meal/53155',
    })
  })
})
