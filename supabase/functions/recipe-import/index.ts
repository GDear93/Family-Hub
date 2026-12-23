// Fetches a recipe page and returns its schema.org recipe (title, servings, ingredients, steps).
// Runs server-side because browsers can't fetch other sites (CORS). Requires a signed-in user
// (the gateway verifies the JWT).
import { extractRecipe, isSafePublicUrl } from '../_shared/recipeLd.ts'
import { safeFetch, UnsafeUrl } from '../_shared/safeFetch.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const MAX_BYTES = 3_000_000

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  let url = ''
  try {
    url = String((await req.json()).url ?? '').trim()
  } catch {
    return json({ error: 'Send JSON like {"url": "https://..."}' }, 400)
  }
  if (!isSafePublicUrl(url)) return json({ error: "That doesn't look like a recipe web address." }, 400)

  let res: Response
  try {
    // Redirects are followed one hop at a time, each checked, so a link can't bounce us into a private network.
    res = await safeFetch(url, {
      signal: AbortSignal.timeout(10_000),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FamilyHubRecipeImport/1.0)', Accept: 'text/html,application/xhtml+xml' },
    })
  } catch (err) {
    if (err instanceof UnsafeUrl) return json({ error: 'That link redirects somewhere we can’t follow.' }, 400)
    return json({ error: "Couldn't reach that website. Check the link and try again." }, 502)
  }
  if (!res.ok) return json({ error: `The website refused the request (${res.status}). Some sites block imports; type the recipe in instead.` }, 502)

  const reader = res.body?.getReader()
  if (!reader) return json({ error: 'The page was empty.' }, 502)
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > MAX_BYTES) {
      await reader.cancel()
      break
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0))
  let offset = 0
  for (const c of chunks) {
    bytes.set(c, offset)
    offset += c.length
  }
  const html = new TextDecoder().decode(bytes)

  const recipe = extractRecipe(html)
  if (!recipe) return json({ error: "Couldn't find a recipe on that page. Type it in instead." }, 422)
  return json({ recipe: { ...recipe, sourceUrl: res.url || url } })
})
