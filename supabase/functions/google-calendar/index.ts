// Two-way sync between each household's Family Hub calendar and one Google calendar.
//
// GET  ?code=…&state=…            Google's sign-in comes back here (the OAuth redirect URI).
// POST {"action":"start", householdId}             adult: returns Google's sign-in URL.
// POST {"action":"calendars", householdId}         adult: calendars the account can edit.
// POST {"action":"choose", householdId, calendarId} adult: pick the calendar, then first sync.
// POST {"action":"sync", householdId}              member: sync now (the app calls this after edits).
// POST {"action":"run"}  + x-cron-secret           pg_cron: sync every connected household.
//
// Sync = push Family Hub changes (tombstones, then dirty events) and then pull Google's changes
// with an incremental sync token. Writes run with app.google_sync = 'on' so they aren't seen as
// app edits. The refresh token is stored AES-GCM encrypted with GOOGLE_TOKEN_KEY.
import postgres from 'npm:postgres@3.4.11'
import { fromGoogle, toGoogle, type GoogleEvent, type LocalEvent } from '../_shared/google.ts'
import { APP_NAME } from '../_shared/brand.ts'

const env = (name: string, fallback = '') => Deno.env.get(name) ?? fallback
const SUPABASE_URL = env('SUPABASE_URL')
const APP_URL = env('APP_URL', 'https://family-hub.g-dear.workers.dev')
const API = env('GOOGLE_API_BASE', 'https://www.googleapis.com')
const TOKEN_URL = env('GOOGLE_TOKEN_URL', 'https://oauth2.googleapis.com/token')
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const REDIRECT_URI = env('GOOGLE_REDIRECT_URI', `${SUPABASE_URL}/functions/v1/google-calendar`)
const SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.calendarlist.readonly']

const sql = postgres(env('SUPABASE_DB_URL'), { prepare: false, max: 3, idle_timeout: 20 })

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

class ReconnectError extends Error {}
class UserError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message)
  }
}

// ---------------------------------------------------------------- encryption

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
let cryptoKey: Promise<CryptoKey> | null = null
function tokenKey(): Promise<CryptoKey> {
  const raw = env('GOOGLE_TOKEN_KEY')
  if (!raw) throw new Error('GOOGLE_TOKEN_KEY is not set')
  cryptoKey ??= crypto.subtle.importKey('raw', unb64(raw), 'AES-GCM', false, ['encrypt', 'decrypt'])
  return cryptoKey
}
export async function encrypt(text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await tokenKey(), new TextEncoder().encode(text)))
  return `v1.${b64(iv)}.${b64(ct)}`
}
async function decrypt(blob: string): Promise<string> {
  const [v, iv, ct] = blob.split('.')
  if (v !== 'v1' || !iv || !ct) throw new ReconnectError('Stored Google access is unreadable')
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await tokenKey(), unb64(ct))
  return new TextDecoder().decode(pt)
}

// ---------------------------------------------------------------- Google API

async function tokenRequest(params: Record<string, string>) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), ...params }),
  })
  const body = await res.json().catch(() => ({}))
  return { ok: res.ok, body: body as Record<string, string> }
}

const accessTokens = new Map<string, { token: string; expires: number }>()
async function accessToken(householdId: string, refreshEnc: string): Promise<string> {
  const cached = accessTokens.get(householdId)
  if (cached && cached.expires > Date.now() + 60_000) return cached.token
  const { ok, body } = await tokenRequest({ grant_type: 'refresh_token', refresh_token: await decrypt(refreshEnc) })
  if (!ok) {
    if (body.error === 'invalid_grant') throw new ReconnectError('Google access was removed or expired.')
    throw new Error(`Google sign-in refresh failed (${body.error ?? 'unknown'})`)
  }
  accessTokens.set(householdId, { token: body.access_token, expires: Date.now() + Number(body.expires_in ?? 3600) * 1000 })
  return body.access_token
}

async function gapi(token: string, method: string, path: string, opts: { query?: Record<string, string>; body?: unknown; etag?: string } = {}) {
  const url = new URL(`${API}/calendar/v3${path}`)
  for (const [k, v] of Object.entries(opts.query ?? {})) url.searchParams.set(k, v)
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` }
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  if (opts.etag) headers['If-Match'] = opts.etag
  const res = await fetch(url, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) })
  if (res.status === 401) {
    throw new ReconnectError('Google refused the stored access.')
  }
  const text = await res.text()
  let data: Record<string, unknown> = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    /* not JSON */
  }
  return { status: res.status, data }
}

const calPath = (calendarId: string) => `/calendars/${encodeURIComponent(calendarId)}`
const stripNulls = (o: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(o)
      .filter(([, v]) => v !== null)
      .map(([k, v]) => [k, v && typeof v === 'object' && !Array.isArray(v) ? stripNulls(v as Record<string, unknown>) : v]),
  )

// ---------------------------------------------------------------- sync

interface Link {
  household_id: string
  calendar_id: string
  refresh_token_enc: string
  sync_token: string | null
}

type Tx = postgres.TransactionSql
async function syncWrite<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return (await sql.begin(async (tx) => {
    await tx`select set_config('app.google_sync', 'on', true)`
    return fn(tx)
  })) as T
}

async function push(link: Link, token: string, tz: string) {
  const cal = calPath(link.calendar_id)
  let errors = 0

  for (const { google_event_id } of await sql`select google_event_id from private.google_deletions where household_id = ${link.household_id}`) {
    const r = await gapi(token, 'DELETE', `${cal}/events/${encodeURIComponent(google_event_id)}`)
    if (r.status < 300 || r.status === 404 || r.status === 410) {
      await sql`delete from private.google_deletions where household_id = ${link.household_id} and google_event_id = ${google_event_id}`
    } else errors++
  }

  const dirty = await sql`
    select e.id, e.title, e.notes, e.location, e.all_day, e.starts_at, e.ends_at, e.rrule,
           array(select to_char(d, 'YYYY-MM-DD') from unnest(e.exdates) d) as exdates,
           e.google_event_id, e.google_etag, e.google_recurring_event_id, e.updated_at::text as stamp,
           array(select em.member_id from public.event_members em where em.event_id = e.id) as member_ids
    from public.events e
    where e.household_id = ${link.household_id} and e.sync_state = 'dirty' and not e.read_only
    order by e.google_recurring_event_id nulls first, e.created_at`

  for (const e of dirty) {
    const local: LocalEvent = {
      id: e.id, title: e.title, notes: e.notes, location: e.location, all_day: e.all_day,
      starts_at: new Date(e.starts_at).toISOString(), ends_at: new Date(e.ends_at).toISOString(), rrule: e.rrule, exdates: e.exdates,
    }
    const body = toGoogle(local, e.member_ids, tz, Boolean(e.google_recurring_event_id))
    let r: { status: number; data: Record<string, unknown> }
    if (e.google_event_id) {
      r = await gapi(token, 'PATCH', `${cal}/events/${encodeURIComponent(e.google_event_id)}`, { body, etag: e.google_etag ?? undefined })
      if (r.status === 412) continue // Changed in Google since we last looked: the pull below decides.
      if ((r.status === 404 || r.status === 410) && !e.google_recurring_event_id) r = await gapi(token, 'POST', `${cal}/events`, { body: stripNulls(body) })
    } else {
      r = await gapi(token, 'POST', `${cal}/events`, { body: stripNulls(body) })
    }
    if (r.status >= 300) {
      errors++
      console.error('push failed', r.status, JSON.stringify(r.data).slice(0, 300))
      continue
    }
    await syncWrite(
      (tx) => tx`
        update public.events
        set google_event_id = ${r.data.id as string}, google_etag = ${r.data.etag as string}, google_updated_at = ${r.data.updated as string},
            sync_state = case when updated_at::text = ${e.stamp} then 'synced' else sync_state end
        where id = ${e.id}`,
    )
  }
  return errors
}

async function pull(link: Link, token: string, tz: string) {
  const cal = calPath(link.calendar_id)
  let syncToken = link.sync_token
  let items: GoogleEvent[] = []
  let nextSyncToken: string | undefined
  let full = !syncToken
  for (let page: string | undefined, guard = 0; guard < 200; guard++) {
    const query: Record<string, string> = { maxResults: '250', showDeleted: 'true', singleEvents: 'false' }
    if (syncToken) query.syncToken = syncToken
    if (page) query.pageToken = page
    const r = await gapi(token, 'GET', `${cal}/events`, { query })
    if (r.status === 410) {
      // Sync token expired: start again with a full sync.
      syncToken = null
      full = true
      items = []
      page = undefined
      continue
    }
    if (r.status >= 300) throw new Error(`Google returned ${r.status} listing events`)
    items.push(...((r.data.items as GoogleEvent[]) ?? []))
    page = r.data.nextPageToken as string | undefined
    if (!page) {
      nextSyncToken = r.data.nextSyncToken as string | undefined
      break
    }
  }

  const members = new Set((await sql`select id from public.members where household_id = ${link.household_id}`).map((m) => m.id as string))
  // Series first, so moved/cancelled occurrences can find their series.
  items.sort((a, b) => Number(Boolean(a.recurringEventId)) - Number(Boolean(b.recurringEventId)))

  for (const item of items) {
    const g = fromGoogle(item, tz, members)
    await syncWrite(async (tx) => {
      const [local] = await tx`select id, sync_state, google_etag, updated_at from public.events where household_id = ${link.household_id} and google_event_id = ${g.googleId}`
      const addExdate = async (seriesId: string | undefined, date: string | undefined) => {
        if (!seriesId || !date) return
        await tx`update public.events set exdates = array(select distinct unnest(exdates || ${date}::date) order by 1)
                 where household_id = ${link.household_id} and google_event_id = ${seriesId} and not (${date}::date = any(exdates))`
      }
      if (g.kind === 'cancelled') {
        if (g.recurringEventId) await addExdate(g.recurringEventId, g.originalDate)
        await tx`delete from public.events where household_id = ${link.household_id} and (google_event_id = ${g.googleId} or google_recurring_event_id = ${g.googleId})`
        return
      }
      if (local && local.google_etag === item.etag) return
      if (local && local.sync_state === 'dirty' && item.updated && new Date(local.updated_at) > new Date(item.updated)) return // our newer edit wins
      const f = g.fields
      let id: string
      if (local) {
        id = local.id
        await tx`
          update public.events set title = ${f.title}, notes = ${f.notes}, location = ${f.location}, all_day = ${f.all_day},
            starts_at = ${f.starts_at}, ends_at = ${f.ends_at}, rrule = ${f.rrule}, exdates = ${f.exdates}::date[], read_only = ${f.read_only},
            google_etag = ${item.etag ?? null}, google_updated_at = ${item.updated ?? null}, google_recurring_event_id = ${g.recurringEventId ?? null},
            sync_state = 'synced'
          where id = ${id}`
      } else {
        const [row] = await tx`
          insert into public.events (household_id, title, notes, location, all_day, starts_at, ends_at, rrule, exdates, read_only,
                                     google_event_id, google_etag, google_updated_at, google_recurring_event_id, sync_state)
          values (${link.household_id}, ${f.title}, ${f.notes}, ${f.location}, ${f.all_day}, ${f.starts_at}, ${f.ends_at}, ${f.rrule},
                  ${f.exdates}::date[], ${f.read_only}, ${g.googleId}, ${item.etag ?? null}, ${item.updated ?? null}, ${g.recurringEventId ?? null}, 'synced')
          returning id`
        id = row.id
      }
      if (g.memberIds) {
        await tx`delete from public.event_members where event_id = ${id}`
        for (const m of g.memberIds) await tx`insert into public.event_members (event_id, household_id, member_id) values (${id}, ${link.household_id}, ${m}) on conflict do nothing`
      }
      if (g.kind === 'exception') await addExdate(g.recurringEventId, g.originalDate)
    })
  }

  if (full) {
    // Anything we hold from Google that a full listing no longer has was deleted there.
    const seen = items.filter((i) => i.status !== 'cancelled').map((i) => i.id)
    await syncWrite(
      (tx) => tx`delete from public.events where household_id = ${link.household_id} and google_event_id is not null and sync_state = 'synced'
                 and not (google_event_id = any(${seen}::text[]))`,
    )
  }
  if (nextSyncToken) await sql`update private.calendar_links set sync_token = ${nextSyncToken} where household_id = ${link.household_id}`
}

/** Syncs one household. Returns a short result; never throws. */
async function syncHousehold(householdId: string): Promise<{ ok: boolean; message?: string }> {
  const [link] = await sql<Link[]>`
    update private.calendar_links set lock_until = now() + interval '3 minutes'
    where household_id = ${householdId} and status = 'connected' and calendar_id is not null
      and (lock_until is null or lock_until < now())
    returning household_id, calendar_id, refresh_token_enc, sync_token`
  if (!link) return { ok: false, message: 'Not connected, or a sync is already running.' }
  try {
    const [{ timezone }] = await sql`select timezone from public.households where id = ${householdId}`
    const token = await accessToken(householdId, link.refresh_token_enc)
    const pushErrors = await push(link, token, timezone)
    await pull(link, token, timezone)
    await sql`update private.calendar_links set last_synced_at = now(), lock_until = null,
              last_error = ${pushErrors ? `${pushErrors} change(s) couldn't be sent to Google; retrying.` : null}
              where household_id = ${householdId}`
    return { ok: true }
  } catch (err) {
    const reconnect = err instanceof ReconnectError
    const message = reconnect ? 'Google access was removed or expired. Reconnect Google Calendar.' : String((err as Error).message ?? err).slice(0, 300)
    console.error('sync failed', householdId, message)
    await sql`update private.calendar_links set lock_until = null, last_error = ${message}, status = ${reconnect ? 'needs_reconnect' : 'connected'}
              where household_id = ${householdId}`
    return { ok: false, message }
  }
}

// ---------------------------------------------------------------- requests

async function userId(req: Request): Promise<string | null> {
  const authorization = req.headers.get('authorization') ?? ''
  if (!authorization.startsWith('Bearer ')) return null
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { authorization, apikey: req.headers.get('apikey') || env('SUPABASE_ANON_KEY') } })
  if (!res.ok) return null
  return ((await res.json()) as { id?: string }).id ?? null
}

async function requireMember(req: Request, householdId: unknown, adult: boolean): Promise<string> {
  const uid = await userId(req)
  if (!uid) throw new UserError('Sign in first.', 401)
  if (typeof householdId !== 'string' || !/^[0-9a-f-]{36}$/i.test(householdId)) throw new UserError('Missing household.')
  const [m] = await sql`select role from public.members where household_id = ${householdId} and user_id = ${uid}`
  if (!m || (adult && m.role !== 'adult')) throw new UserError(adult ? 'Only adults can change the Google connection.' : 'Not a member of this household.', 403)
  return uid
}

async function sameSecret(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false
  const enc = new TextEncoder()
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))])
  const ax = new Uint8Array(x)
  const by = new Uint8Array(y)
  let diff = 0
  for (let i = 0; i < ax.length; i++) diff |= ax[i] ^ by[i]
  return diff === 0
}

function page(title: string, message: string, status = 400) {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)
  return new Response(
    `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><body style="font-family:system-ui;padding:2rem;max-width:32rem;margin:auto"><h1>${esc(title)}</h1><p>${esc(message)}</p><p><a href="${APP_URL}/family">Back to ${esc(APP_NAME)}</a></p></body>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )
}

/** Sends the browser back to Family Hub, with a message if something went wrong. (Supabase serves
 *  function HTML as plain text, so errors are shown by the app rather than on a page here.) */
function backToApp(error?: string): Response {
  const to = new URL(`${APP_URL}/family`)
  if (error) to.searchParams.set('google_error', error)
  else to.searchParams.set('google', 'connected')
  return new Response(null, { status: 302, headers: { Location: to.toString() } })
}

async function callback(url: URL): Promise<Response> {
  const state = url.searchParams.get('state') ?? ''
  const code = url.searchParams.get('code')
  const [st] = await sql`delete from private.google_oauth_states where state = ${state} and created_at > now() - interval '15 minutes' returning household_id, user_id`
  if (!st) return backToApp('That Google sign-in link had expired or was already used. Tap Connect again.')
  if (!code) return backToApp(`Google sign-in was cancelled (${url.searchParams.get('error') ?? 'no code'}), so nothing was connected.`)
  const [adult] = await sql`select 1 from public.members where household_id = ${st.household_id} and user_id = ${st.user_id} and role = 'adult'`
  if (!adult) return backToApp('Only adults in the household can connect Google Calendar.')

  const { ok, body } = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI })
  if (!ok || !body.refresh_token) {
    console.error('token exchange failed', body.error, body.error_description)
    return backToApp(`Google didn't give ${APP_NAME} access (${body.error ?? 'no refresh token'}${body.error_description ? `: ${body.error_description}` : ''}). Check the Google keys in Supabase, then try again.`)
  }
  let email: string | null = null
  try {
    email = JSON.parse(atob(body.id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email ?? null
  } catch {
    /* email is only for display */
  }
  const enc = await encrypt(body.refresh_token)
  accessTokens.set(st.household_id, { token: body.access_token, expires: Date.now() + Number(body.expires_in ?? 3600) * 1000 })
  // Reconnecting the same account keeps the chosen calendar and sync position.
  await sql`
    insert into private.calendar_links (household_id, google_email, refresh_token_enc, status, connected_by)
    values (${st.household_id}, ${email}, ${enc}, 'choose_calendar', ${st.user_id})
    on conflict (household_id) do update set
      refresh_token_enc = excluded.refresh_token_enc,
      connected_by = excluded.connected_by,
      last_error = null,
      status = case when calendar_links.calendar_id is not null and calendar_links.google_email is not distinct from excluded.google_email then 'connected' else 'choose_calendar' end,
      calendar_id = case when calendar_links.google_email is not distinct from excluded.google_email then calendar_links.calendar_id end,
      calendar_name = case when calendar_links.google_email is not distinct from excluded.google_email then calendar_links.calendar_name end,
      sync_token = case when calendar_links.google_email is not distinct from excluded.google_email then calendar_links.sync_token end,
      google_email = excluded.google_email`
  return backToApp()
}

async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method === 'GET') {
    if (url.searchParams.has('state')) return callback(url)
    return page(APP_NAME, 'Nothing to see here.', 404)
  }
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  let input: Record<string, unknown> = {}
  try {
    input = await req.json()
  } catch {
    return json({ error: 'Send JSON.' }, 400)
  }
  const action = String(input.action ?? '')
  const householdId = input.householdId as string

  if (action === 'run') {
    if (!(await sameSecret(req.headers.get('x-cron-secret') ?? '', env('CRON_SECRET')))) return json({ error: 'Forbidden' }, 403)
    const links = await sql`select household_id from private.calendar_links where status = 'connected' and calendar_id is not null`
    const results = []
    for (const l of links) results.push(await syncHousehold(l.household_id))
    return json({ households: links.length, ok: results.filter((r) => r.ok).length })
  }

  if (action === 'start') {
    const uid = await requireMember(req, householdId, true)
    if (!env('GOOGLE_CLIENT_ID') || !env('GOOGLE_CLIENT_SECRET')) throw new UserError('Google Calendar isn’t set up on the server yet (missing Google keys).', 503)
    const state = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '')
    await sql`delete from private.google_oauth_states where created_at < now() - interval '15 minutes' or household_id = ${householdId}`
    await sql`insert into private.google_oauth_states (state, household_id, user_id) values (${state}, ${householdId}, ${uid})`
    const auth = new URL(AUTH_URL)
    auth.search = new URLSearchParams({
      client_id: env('GOOGLE_CLIENT_ID'), redirect_uri: REDIRECT_URI, response_type: 'code', scope: SCOPES.join(' '),
      access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
    }).toString()
    return json({ url: auth.toString() })
  }

  if (action === 'calendars' || action === 'choose') {
    await requireMember(req, householdId, true)
    const [link] = await sql`select household_id, refresh_token_enc from private.calendar_links where household_id = ${householdId}`
    if (!link) throw new UserError('Connect Google first.')
    const token = await accessToken(householdId, link.refresh_token_enc)
    const r = await gapi(token, 'GET', '/users/me/calendarList', { query: { minAccessRole: 'writer', maxResults: '250' } })
    if (r.status >= 300) throw new Error(`Google returned ${r.status} listing calendars`)
    const calendars = ((r.data.items as { id: string; summary: string; summaryOverride?: string; primary?: boolean }[]) ?? []).map((c) => ({
      id: c.id, name: c.summaryOverride || c.summary, primary: Boolean(c.primary),
    }))
    if (action === 'calendars') return json({ calendars })
    const chosen = calendars.find((c) => c.id === input.calendarId)
    if (!chosen) throw new UserError('That calendar isn’t one this Google account can edit.')
    await sql`update private.calendar_links set calendar_id = ${chosen.id}, calendar_name = ${chosen.name}, status = 'connected', sync_token = null, last_error = null
              where household_id = ${householdId}`
    return json(await syncHousehold(householdId))
  }

  if (action === 'sync') {
    await requireMember(req, householdId, false)
    return json(await syncHousehold(householdId))
  }

  return json({ error: 'Unknown action' }, 400)
}

Deno.serve(async (req) => {
  try {
    return await handle(req)
  } catch (err) {
    if (err instanceof UserError) return json({ error: err.message }, err.status)
    if (err instanceof ReconnectError) return json({ error: 'Google access was removed or expired. Reconnect Google Calendar.' }, 409)
    console.error('google-calendar error', String(err))
    return json({ error: 'Something went wrong talking to Google. Try again in a minute.' }, 500)
  }
})
