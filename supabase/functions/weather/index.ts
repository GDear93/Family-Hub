// Weather for the Today screen, fetched server-side so a paid API key (commercial use) stays
// secret, and cached per town for 30 minutes in private.weather_cache.
// POST {"action":"forecast", latitude, longitude, timezone}  → Open-Meteo forecast JSON
// POST {"action":"search", query}                           → Open-Meteo geocoding JSON
// Signed-in users only: the gateway verifies the Supabase JWT.
import postgres from 'npm:postgres@3.4.11'
import { cacheKey, forecastUrl, geocodeUrl, validForecastInput, validQuery } from '../_shared/weatherApi.ts'

const env = (name: string) => Deno.env.get(name) ?? ''
const API_KEY = env('OPEN_METEO_API_KEY')
const sql = postgres(env('SUPABASE_DB_URL'), { prepare: false, max: 2, idle_timeout: 20 })

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

async function upstream(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(8_000) })
  if (!res.ok) throw new Error(`upstream ${res.status}`)
  return await res.json()
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Send JSON' }, 400)
  }

  try {
    if (body.action === 'forecast') {
      const { latitude, longitude, timezone } = body
      if (!validForecastInput(latitude, longitude, timezone)) return json({ error: 'Bad location' }, 400)
      const key = cacheKey(latitude as number, longitude as number, timezone)
      const [hit] = await sql`select body from private.weather_cache where key = ${key} and fetched_at > now() - interval '30 minutes'`
      if (hit) return json(hit.body)
      const fresh = await upstream(forecastUrl(latitude as number, longitude as number, timezone, API_KEY))
      await sql`insert into private.weather_cache (key, body) values (${key}, ${sql.json(fresh as never)})
        on conflict (key) do update set body = excluded.body, fetched_at = now()`
      await sql`delete from private.weather_cache where fetched_at < now() - interval '1 day'`
      return json(fresh)
    }
    if (body.action === 'search') {
      if (!validQuery(body.query)) return json({ error: 'Type at least two letters' }, 400)
      return json(await upstream(geocodeUrl(body.query.trim(), API_KEY)))
    }
  } catch (err) {
    console.error('weather failed', String(err))
    return json({ error: 'Weather is unavailable right now.' }, 502)
  }
  return json({ error: 'Unknown action' }, 400)
})
