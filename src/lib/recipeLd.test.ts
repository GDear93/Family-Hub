import { describe, expect, it } from 'vitest'
import { cleanText, extractRecipe, isSafePublicUrl } from '../../supabase/functions/_shared/recipeLd.ts'

const page = (ld: unknown) => `<html><head><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body></body></html>`

describe('extractRecipe', () => {
  it('reads a plain Recipe object', () => {
    const r = extractRecipe(page({ '@context': 'https://schema.org', '@type': 'Recipe', name: 'Chilli con carne', recipeYield: '4 servings', recipeIngredient: ['500g beef mince', '1 onion, chopped'], recipeInstructions: [{ '@type': 'HowToStep', text: 'Brown the mince.' }, { '@type': 'HowToStep', text: 'Add the onion &amp; cook.' }] }))
    expect(r).toEqual({ title: 'Chilli con carne', servings: 4, ingredients: ['500g beef mince', '1 onion, chopped'], method: ['Brown the mince.', 'Add the onion & cook.'] })
  })

  it('finds a recipe inside @graph with sections and array types', () => {
    const r = extractRecipe(page({ '@graph': [{ '@type': 'WebPage' }, { '@type': ['Recipe', 'NewsArticle'], name: 'Roast chicken', recipeYield: ['6', '6 people'], recipeIngredient: ['1 whole chicken'], recipeInstructions: [{ '@type': 'HowToSection', name: 'Prep', itemListElement: [{ '@type': 'HowToStep', text: 'Heat the oven.' }] }] }] }))
    expect(r?.title).toBe('Roast chicken')
    expect(r?.servings).toBe(6)
    expect(r?.method).toEqual(['Heat the oven.'])
  })

  it('splits string instructions and skips broken JSON blocks', () => {
    const html = `<script type="application/ld+json">{ broken</script>` + page({ '@type': 'Recipe', name: 'Pancakes', recipeYield: 8, recipeIngredient: ['100g flour'], recipeInstructions: '1. Whisk everything.\n2. Fry in a hot pan.' })
    expect(extractRecipe(html)?.method).toEqual(['Whisk everything.', 'Fry in a hot pan.'])
  })

  it('returns null when there is no recipe', () => {
    expect(extractRecipe(page({ '@type': 'Article', name: 'News' }))).toBeNull()
    expect(extractRecipe('<html></html>')).toBeNull()
  })

  it('cleans HTML out of text', () => {
    expect(cleanText('<b>Stir</b>&nbsp;well &#8211; then serve &frac12;')).toBe('Stir well – then serve ½')
  })
})

describe('isSafePublicUrl', () => {
  it.each([
    ['https://www.bbcgoodfood.com/recipes/chilli', true],
    ['http://example.co.uk/recipe', true],
    ['ftp://example.com/x', false],
    ['http://localhost:3000', false],
    ['http://127.0.0.1/admin', false],
    ['http://192.168.1.1', false],
    ['http://10.0.0.5', false],
    ['http://169.254.169.254/latest/meta-data', false],
    ['http://[::1]/', false],
    ['https://user:pass@example.com', false],
    ['https://example.com:8080/x', false],
    ['not a url', false],
  ])('%s → %s', (url, ok) => {
    expect(isSafePublicUrl(url)).toBe(ok)
  })
})
