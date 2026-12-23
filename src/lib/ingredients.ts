/**
 * Ingredient lines: parsing ("2 tbsp olive oil"), formatting, scaling and merging
 * duplicates for the shopping list. Metric-first (UK).
 */

export interface Ingredient {
  quantity: number | null
  unit: string | null
  name: string
}

export const UNIT_ALIASES: Record<string, string> = {
  g: 'g', gram: 'g', grams: 'g', gr: 'g',
  kg: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
  ml: 'ml', millilitre: 'ml', millilitres: 'ml', milliliter: 'ml', milliliters: 'ml',
  l: 'l', litre: 'l', litres: 'l', liter: 'l', liters: 'l',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
  tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', tbs: 'tbsp',
  cup: 'cup', cups: 'cup',
  oz: 'oz', lb: 'lb', lbs: 'lb',
  pinch: 'pinch', pinches: 'pinch',
  clove: 'clove', cloves: 'clove',
  tin: 'tin', tins: 'tin', can: 'tin', cans: 'tin',
  pack: 'pack', packs: 'pack', packet: 'pack', packets: 'pack',
  bunch: 'bunch', bunches: 'bunch',
  handful: 'handful', handfuls: 'handful',
  slice: 'slice', slices: 'slice',
}

const UNICODE_FRACTIONS: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 }

function parseNumber(token: string): number | null {
  if (/^\d+([.,]\d+)?$/.test(token)) return Number(token.replace(',', '.'))
  const frac = token.match(/^(\d+)\/(\d+)$/)
  if (frac && Number(frac[2]) !== 0) return Number(frac[1]) / Number(frac[2])
  const mixedUnicode = token.match(/^(\d*)([¼½¾⅓⅔⅛])$/)
  if (mixedUnicode) return (mixedUnicode[1] ? Number(mixedUnicode[1]) : 0) + UNICODE_FRACTIONS[mixedUnicode[2]]
  return null
}

/** Parses "1 1/2 cups flour", "500g beef mince", "½ tsp salt", "1 x 400g tin tomatoes", "Salt and pepper". */
export function parseIngredient(line: string): Ingredient {
  let rest = line.trim().replace(/^[-•*]\s*/, '').replace(/\s+/g, ' ')
  if (!rest) return { quantity: null, unit: null, name: '' }

  // Split a number glued to a unit: "500g" → "500 g", "1.5kg" → "1.5 kg".
  rest = rest.replace(/^(\d+(?:[.,]\d+)?|\d*[¼½¾⅓⅔⅛])([a-zA-Z]+)\b/, '$1 $2')

  const tokens = rest.split(' ')
  let quantity: number | null = null
  let used = 0
  const first = parseNumber(tokens[0] ?? '')
  if (first !== null) {
    quantity = first
    used = 1
    const second = tokens[1] ? parseNumber(tokens[1]) : null
    if (second !== null && second < 1 && /\//.test(tokens[1] ?? '')) {
      quantity += second
      used = 2
    }
    // "1 x 400g tin chopped tomatoes": the multiplier is the quantity, the rest is the name.
    if (/^x$/i.test(tokens[used] ?? '')) {
      return { quantity, unit: null, name: tokens.slice(used + 1).join(' ') }
    }
  }

  let unit: string | null = null
  if (quantity !== null) {
    const candidate = (tokens[used] ?? '').toLowerCase().replace(/\.$/, '')
    if (UNIT_ALIASES[candidate] && tokens.length > used + 1) {
      unit = UNIT_ALIASES[candidate]
      used += 1
      if ((tokens[used] ?? '').toLowerCase() === 'of') used += 1
    }
  }

  const name = tokens.slice(used).join(' ').trim()
  return { quantity, unit, name: name || rest }
}

const NICE_FRACTIONS: [number, string][] = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']]

/** 1.5 → "1½", 0.333 → "⅓", 250 → "250", 1.234 → "1.23". */
export function formatQuantity(q: number): string {
  const whole = Math.floor(q)
  const frac = q - whole
  if (frac < 0.01) return String(whole)
  if (q < 20) {
    const nice = NICE_FRACTIONS.find(([v]) => Math.abs(v - frac) < 0.01)
    if (nice) return `${whole || ''}${nice[1]}`
  }
  return String(Math.round(q * 100) / 100)
}

export function formatIngredient(i: Ingredient): string {
  if (i.quantity === null) return i.name
  const q = formatQuantity(i.quantity)
  if (!i.unit) return `${q} ${i.name}`
  const tight = ['g', 'kg', 'ml', 'l', 'oz', 'lb'].includes(i.unit)
  const plural = !tight && !['tsp', 'tbsp'].includes(i.unit) && i.quantity > 1
  const unit = plural ? (/(ch|sh)$/.test(i.unit) ? `${i.unit}es` : `${i.unit}s`) : i.unit
  return `${q}${tight ? '' : ' '}${unit} ${i.name}`
}

export function scaleIngredient(i: Ingredient, factor: number): Ingredient {
  return i.quantity === null ? i : { ...i, quantity: i.quantity * factor }
}

/** Base units so 200 g + 1 kg can be added together. */
function toBase(i: Ingredient): { quantity: number | null; unit: string | null } {
  if (i.quantity === null) return { quantity: null, unit: i.unit }
  if (i.unit === 'kg') return { quantity: i.quantity * 1000, unit: 'g' }
  if (i.unit === 'l') return { quantity: i.quantity * 1000, unit: 'ml' }
  return { quantity: i.quantity, unit: i.unit }
}

function fromBase(quantity: number, unit: string | null): { quantity: number; unit: string | null } {
  if (unit === 'g' && quantity >= 1000) return { quantity: quantity / 1000, unit: 'kg' }
  if (unit === 'ml' && quantity >= 1000) return { quantity: quantity / 1000, unit: 'l' }
  return { quantity, unit }
}

function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/,.*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/([a-z]{3})(es|s)$/, '$1') // no lookbehind: older iPads (Safari 15) can't parse it
}

/**
 * Combines ingredients for the shopping list: same name and compatible unit are added up;
 * things without a quantity ("salt") appear once.
 */
export function mergeIngredients(list: Ingredient[]): Ingredient[] {
  const merged = new Map<string, Ingredient>()
  for (const i of list) {
    // Shopping needs the thing, not the prep: "onion, chopped" → "onion".
    const name = i.name.replace(/,.*$/, '').replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim()
    if (!name) continue
    const base = toBase(i)
    const key = `${normaliseName(name)}|${base.quantity === null ? '-' : (base.unit ?? '')}`
    const existing = merged.get(key)
    if (!existing) merged.set(key, { quantity: base.quantity, unit: base.unit, name })
    else {
      if (existing.quantity !== null && base.quantity !== null) existing.quantity += base.quantity
      // Prefer the fuller wording ("onions" over "onion").
      if (name.length > existing.name.length) existing.name = name
    }
  }
  return [...merged.values()].map((i) => (i.quantity === null ? i : { ...i, ...fromBase(i.quantity, i.unit) }))
}
