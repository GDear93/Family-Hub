/**
 * Pulls a recipe out of a web page's schema.org JSON-LD (what most recipe sites publish
 * for Google). Pure TypeScript: used by the recipe-import Edge Function (Deno) and
 * unit-tested with Vitest.
 */

export interface ImportedRecipe {
  title: string
  servings: number | null
  ingredients: string[]
  method: string[]
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°' }

export function cleanText(s: string): string {
  return s
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z0-9]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim()
}

function isRecipe(node: { [k: string]: Json }): boolean {
  const t = node['@type']
  return t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'))
}

function findRecipe(node: Json): { [k: string]: Json } | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findRecipe(n)
      if (r) return r
    }
    return null
  }
  if (node && typeof node === 'object') {
    if (isRecipe(node)) return node
    for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage']) {
      if (key in node) {
        const r = findRecipe(node[key])
        if (r) return r
      }
    }
  }
  return null
}

function servingsFrom(y: Json): number | null {
  const values = Array.isArray(y) ? y : [y]
  for (const v of values) {
    const n = typeof v === 'number' ? v : typeof v === 'string' ? Number.parseInt(v.match(/\d+/)?.[0] ?? '', 10) : NaN
    if (Number.isFinite(n) && n > 0 && n <= 50) return n
  }
  return null
}

function stepsFrom(ins: Json): string[] {
  if (!ins) return []
  if (typeof ins === 'string') {
    return ins
      .replace(/\.\s+(?=\d+\.\s)/g, '.\n') // no lookbehind: Safari 15 can't parse it
      .split(/\n+/)
      .map((s) => cleanText(s).replace(/^\d+[.)]\s*/, ''))
      .filter(Boolean)
  }
  if (Array.isArray(ins)) return ins.flatMap(stepsFrom)
  if (typeof ins === 'object') {
    if ('itemListElement' in ins) return stepsFrom(ins.itemListElement)
    if (typeof ins.text === 'string') return [cleanText(ins.text)].filter(Boolean)
    if (typeof ins.name === 'string') return [cleanText(ins.name)].filter(Boolean)
  }
  return []
}

export function extractRecipe(html: string): ImportedRecipe | null {
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1])
  for (const raw of blocks) {
    let data: Json
    try {
      data = JSON.parse(raw.trim())
    } catch {
      continue
    }
    const recipe = findRecipe(data)
    if (!recipe) continue
    const title = typeof recipe.name === 'string' ? cleanText(recipe.name) : ''
    const ingredients = (Array.isArray(recipe.recipeIngredient) ? recipe.recipeIngredient : Array.isArray(recipe.ingredients) ? recipe.ingredients : [])
      .filter((i): i is string => typeof i === 'string')
      .map(cleanText)
      .filter(Boolean)
    if (!title && ingredients.length === 0) continue
    return {
      title: title.slice(0, 120) || 'Imported recipe',
      servings: servingsFrom(recipe.recipeYield ?? null),
      ingredients: ingredients.slice(0, 100),
      method: stepsFrom(recipe.recipeInstructions ?? null).slice(0, 100),
    }
  }
  return null
}

/** Rejects links that could point the server at private or local addresses. */
export function isSafePublicUrl(raw: string): boolean {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false
  if (url.username || url.password) return false
  if (url.port && url.port !== '80' && url.port !== '443') return false
  const host = url.hostname.toLowerCase()
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return false
  if (host.startsWith('[') || host.includes(':')) return false // IPv6 literals
  const ip = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (ip) {
    const [a, b] = [Number(ip[1]), Number(ip[2])]
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224) return false
  }
  return host.includes('.')
}
