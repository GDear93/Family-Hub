import { UNIT_ALIASES } from '../../lib/ingredients'

export interface TextRecipe {
  title: string
  servings: number | null
  ingredients: string[]
  method: string[]
}

const INGREDIENT_HEAD = /^(ingredients?|you will need|what you need|shopping list|from your box|from your cupboard|pantry items?)\b/i
const METHOD_HEAD = /^(method|instructions?|directions?|steps?|how to make( it)?|preparation|let'?s get cooking)\b/i
const SKIP = /^(nutrition|per serving|allergens?|tags?|cooking time|prep(aration)? time|difficulty|ratings?|reviews?|print|save|share|jump to)\b/i
const QTY = /^(\d+(?:[.,]\d+)?|\d*[¼½¾⅓⅔⅛]|\d+\/\d+|a|an|half|one|two|three|pinch|handful)\b/i

/** Strips bullets, step numbers and checkbox marks copied from web pages or Live Text. */
function clean(line: string): string {
  return line
    .replace(/[\u200b\u00a0]/g, ' ')
    .replace(/^\s*(?:[-•*▢☐□✓✔◦·]|\(?\d{1,2}[.)]|step\s*\d+[:.)]?)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** "Potatoes 450g" or "Garlic clove x2" (how recipe cards print them) → "450g Potatoes" / "2 Garlic clove". */
export function amountFirst(line: string): string {
  if (QTY.test(line)) return line
  const tail = line.match(/^(.*?[A-Za-z)])\s*[(\s]x?\s*(\d+(?:[.,]\d+)?|\d*[¼½¾⅓⅔⅛])\s*([a-zA-Z]{0,12})\)?$/)
  if (!tail) return line
  const [, name, qty, unit] = tail
  if (unit && !UNIT_ALIASES[unit.toLowerCase()]) return line
  return `${qty}${unit} ${name.trim()}`
}

function looksLikeIngredient(line: string): boolean {
  if (line.length > 90) return false
  if (QTY.test(line)) return true
  return amountFirst(line) !== line
}

function servingsIn(text: string): number | null {
  const m = text.match(/\b(?:serves|servings?|makes)\s*:?\s*(\d{1,2})\b/i) ?? text.match(/\b(\d{1,2})\s*(?:servings|people|portions)\b/i)
  const n = m ? Number(m[1]) : NaN
  return n >= 1 && n <= 50 ? n : null
}

/**
 * Sorts pasted recipe text (copied from a web page, or from a photo with iPhone Live Text)
 * into title, servings, ingredients and method. Uses "Ingredients"/"Method" headings when
 * present, and otherwise tells ingredient lines (start or end with an amount) from steps.
 */
export function parseRecipeText(text: string): TextRecipe {
  const lines = text.split(/\r?\n/).map(clean).filter(Boolean)
  const servings = servingsIn(text)
  let section: 'intro' | 'ingredients' | 'method' | 'skip' = 'intro'
  const intro: string[] = []
  const ingredients: string[] = []
  const method: string[] = []
  let sawHeadings = false

  for (const line of lines) {
    if (INGREDIENT_HEAD.test(line) && line.length < 40) {
      section = 'ingredients'
      sawHeadings = true
      continue
    }
    if (METHOD_HEAD.test(line) && line.length < 40) {
      section = 'method'
      sawHeadings = true
      continue
    }
    if (SKIP.test(line) && line.length < 40) {
      // Nutrition, ratings and the like: ignore until the next heading.
      if (section !== 'intro') section = 'skip'
      continue
    }
    if (line.length < 30 && /^(serves|servings?|makes|ready in|prep|cook)\b[^.]*\d/i.test(line) && !/[.!]$/.test(line)) continue
    if (section === 'skip') continue
    if (section === 'ingredients') {
      // A long sentence after the ingredients usually means the method started without a heading.
      if (!looksLikeIngredient(line) && line.length > 60) {
        section = 'method'
        method.push(line)
      } else ingredients.push(amountFirst(line))
    } else if (section === 'method') method.push(line)
    else intro.push(line)
  }

  if (!sawHeadings) {
    // No headings: classify every line after the title.
    for (const line of intro.slice(1)) {
      if (looksLikeIngredient(line)) ingredients.push(amountFirst(line))
      else if (line.length > 30) method.push(line)
    }
  } else {
    // Ingredient-looking lines before the first heading (e.g. Live Text order) still count.
    for (const line of intro.slice(1)) if (looksLikeIngredient(line)) ingredients.unshift(amountFirst(line))
  }

  const title = (intro.find((l) => !looksLikeIngredient(l) && l.length <= 120) ?? '').replace(/\s+recipe$/i, '')
  return { title, servings, ingredients, method }
}
