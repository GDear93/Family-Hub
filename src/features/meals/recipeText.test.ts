import { describe, expect, it } from 'vitest'
import { amountFirst, parseRecipeText } from './recipeText'

describe('parseRecipeText', () => {
  it('reads a web page copy with headings', () => {
    const text = `Chicken & chorizo traybake
Serves 4
Ready in 50 mins
Ingredients
• 8 chicken thighs
• 200g chorizo, sliced
• 2 red onions, cut into wedges
1 tbsp olive oil
Method
1. Heat the oven to 200C/180C fan/gas 6.
2. Put everything in a roasting tin, season and roast for 45 mins.`
    expect(parseRecipeText(text)).toEqual({
      title: 'Chicken & chorizo traybake',
      servings: 4,
      ingredients: ['8 chicken thighs', '200g chorizo, sliced', '2 red onions, cut into wedges', '1 tbsp olive oil'],
      method: ['Heat the oven to 200C/180C fan/gas 6.', 'Put everything in a roasting tin, season and roast for 45 mins.'],
    })
  })

  it('reads a recipe card (amounts after the name) without headings', () => {
    const text = `Creamy Tuscan Chicken
Chicken breast 2
Baby spinach 100g
Cream cheese 60g
Garlic clove x2
Boil the kettle. Halve the cherry tomatoes and finely chop the garlic.
Fry the chicken for 5-6 mins on each side until golden and cooked through.`
    const r = parseRecipeText(text)
    expect(r.title).toBe('Creamy Tuscan Chicken')
    expect(r.ingredients).toEqual(['2 Chicken breast', '100g Baby spinach', '60g Cream cheese', '2 Garlic clove'])
    expect(r.method).toHaveLength(2)
    expect(r.servings).toBeNull()
  })

  it('handles Instructions headings, step labels and checkboxes', () => {
    const r = parseRecipeText(`Pancakes\nYou will need\n▢ 100g plain flour\n▢ 2 large eggs\n▢ 300ml milk\nInstructions\nStep 1 Whisk everything together.\nStep 2 Cook in a hot pan.\nNutrition\nkcal 210`)
    expect(r.ingredients).toEqual(['100g plain flour', '2 large eggs', '300ml milk'])
    expect(r.method).toEqual(['Whisk everything together.', 'Cook in a hot pan.'])
  })
})

describe('amountFirst', () => {
  it.each([
    ['Potatoes 450g', '450g Potatoes'],
    ['Chicken stock paste 10g', '10g Chicken stock paste'],
    ['Red onion 1', '1 Red onion'],
    ['200g pasta', '200g pasta'],
    ['Salt and pepper', 'Salt and pepper'],
  ])('%s', (a, b) => expect(amountFirst(a)).toBe(b))
})
