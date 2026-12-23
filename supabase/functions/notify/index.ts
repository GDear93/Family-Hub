// Phone notifications (web push).
//
// POST {"action": "config"}  → the public VAPID key the app needs to subscribe a device.
// POST {"action": "test"}    → sends a test notification to the signed-in user's devices.
// POST {"action": "run"}     → called every minute by pg_cron (header x-cron-secret): sends
//                              whatever is due (morning summaries, evening chores, event reminders).
//
// Deployed with JWT verification off because pg_cron has no user token; each action checks
// its own credentials. Reads the database directly (SUPABASE_DB_URL), so no table grants to
// the API roles are needed, and nothing here is reachable from the browser except config/test.
import webpush from 'npm:web-push@3.6.7'
import postgres from 'npm:postgres@3.4.11'
import { planNotifications, type Notice } from '../_shared/reminders.ts'
import { dateIn } from '../_shared/zoned.ts'
import { APP_NAME } from '../_shared/brand.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const env = (name: string) => Deno.env.get(name) ?? ''
const VAPID_PUBLIC = env('VAPID_PUBLIC_KEY')
const VAPID_PRIVATE = env('VAPID_PRIVATE_KEY')
const VAPID_SUBJECT = env('VAPID_SUBJECT') || 'https://family-hub.g-dear.workers.dev'
if (VAPID_PUBLIC && VAPID_PRIVATE) webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE)

const sql = postgres(env('SUPABASE_DB_URL'), { prepare: false, max: 2, idle_timeout: 20 })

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

interface Sub {
  id: string
  member_id: string
  endpoint: string
  p256dh: string
  auth: string
}

/** Sends one notification to one device. Removes devices the push service says are gone. */
async function push(sub: Sub, n: Pick<Notice, 'title' | 'body' | 'url'> & { tag: string }): Promise<boolean> {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(n), { TTL: 3600, urgency: 'high' })
    await sql`update public.push_subscriptions set last_sent_at = now() where id = ${sub.id}`
    return true
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode
    if (status === 404 || status === 410) await sql`delete from public.push_subscriptions where id = ${sub.id}`
    console.error('push failed', status ?? String(err))
    return false
  }
}

async function runHousehold(householdId: string, tz: string, now: Date) {
  const today = dateIn(now, tz)
  const [members, settings, subs, events, chores, completions, dinners] = await Promise.all([
    sql`select id, display_name from public.members where household_id = ${householdId}`,
    sql`select member_id, to_char(morning_time, 'HH24:MI') as morning_time, to_char(evening_time, 'HH24:MI') as evening_time, event_reminders
        from public.notification_settings where household_id = ${householdId}`,
    sql<Sub[]>`select id, member_id, endpoint, p256dh, auth from public.push_subscriptions where household_id = ${householdId}`,
    sql`select e.id, e.title, e.location, e.all_day, e.starts_at, e.ends_at, e.rrule, e.reminder_minutes,
               array(select to_char(d, 'YYYY-MM-DD') from unnest(e.exdates) d) as exdates,
               array(select em.member_id from public.event_members em where em.event_id = e.id) as member_ids
        from public.events e
        where e.household_id = ${householdId} and e.starts_at < now() + interval '3 days'
          and (e.rrule is not null or e.ends_at > now() - interval '1 day')`,
    sql`select c.id, c.title, c.rrule, to_char(c.start_date, 'YYYY-MM-DD') as start_date,
               array(select ca.member_id from public.chore_assignees ca where ca.chore_id = c.id) as assignee_ids
        from public.chores c where c.household_id = ${householdId}`,
    sql`select chore_id from public.chore_completions where household_id = ${householdId} and due_date = ${today}`,
    sql`select coalesce(r.title, m.note) as title from public.meal_plan m left join public.recipes r on r.id = m.recipe_id
        where m.household_id = ${householdId} and m.date = ${today} and m.slot = 'dinner' order by m.created_at`,
  ])

  const notices = planNotifications({
    now,
    tz,
    members: members.map((m) => ({ id: m.id, display_name: m.display_name })),
    settings: settings.map((s) => ({ member_id: s.member_id, morning_time: s.morning_time, evening_time: s.evening_time, event_reminders: s.event_reminders })),
    subscribedMemberIds: [...new Set(subs.map((s) => s.member_id))],
    events: events.map((e) => ({
      id: e.id, title: e.title, location: e.location, all_day: e.all_day, rrule: e.rrule, reminder_minutes: e.reminder_minutes,
      starts_at: new Date(e.starts_at).toISOString(), ends_at: new Date(e.ends_at).toISOString(), exdates: e.exdates, member_ids: e.member_ids,
    })),
    chores: chores.map((c) => ({ id: c.id, title: c.title, rrule: c.rrule, start_date: c.start_date, assignee_ids: c.assignee_ids })),
    completedChoreIds: completions.map((c) => c.chore_id),
    dinners: dinners.map((d) => d.title).filter(Boolean),
  })
  if (!notices.length) return 0

  // Claim each notice first so two overlapping runs can't both send it.
  const claimed = await sql`insert into private.notification_log ${sql(notices.map((n) => ({ key: n.key })))} on conflict (key) do nothing returning key`
  const mine = new Set(claimed.map((c) => c.key))
  let sent = 0
  for (const n of notices.filter((x) => mine.has(x.key))) {
    for (const sub of subs.filter((s) => s.member_id === n.memberId)) {
      if (await push(sub, { title: n.title, body: n.body, url: n.url, tag: n.key })) sent++
    }
  }
  return sent
}

async function run() {
  const now = new Date()
  const households = await sql`select distinct h.id, h.timezone from public.households h join public.push_subscriptions s on s.household_id = h.id`
  let sent = 0
  for (const h of households) {
    try {
      sent += await runHousehold(h.id, h.timezone, now)
    } catch (err) {
      console.error('household failed', h.id, String(err))
    }
  }
  await sql`delete from private.notification_log where sent_at < now() - interval '3 days'`
  return { households: households.length, sent }
}

/** The signed-in user's id, checked with Supabase Auth. */
async function userId(req: Request): Promise<string | null> {
  const authorization = req.headers.get('authorization') ?? ''
  if (!authorization.startsWith('Bearer ')) return null
  const res = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, {
    headers: { authorization, apikey: req.headers.get('apikey') || env('SUPABASE_ANON_KEY') },
  })
  if (!res.ok) return null
  return ((await res.json()) as { id?: string }).id ?? null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  let action = ''
  try {
    action = String((await req.json()).action ?? '')
  } catch {
    return json({ error: 'Send JSON like {"action": "config"}' }, 400)
  }

  if (action === 'config') {
    if (!VAPID_PUBLIC) return json({ error: 'Notifications are not set up on the server yet.' }, 503)
    return json({ publicKey: VAPID_PUBLIC })
  }

  if (action === 'test') {
    const uid = await userId(req)
    if (!uid) return json({ error: 'Sign in first.' }, 401)
    const subs = await sql<Sub[]>`select s.id, s.member_id, s.endpoint, s.p256dh, s.auth
      from public.push_subscriptions s join public.members m on m.id = s.member_id where m.user_id = ${uid}`
    let sent = 0
    for (const s of subs) if (await push(s, { title: APP_NAME, body: 'Notifications are working on this device. 🎉', url: '/family', tag: `test:${s.id}` })) sent++
    return json({ devices: subs.length, sent })
  }

  if (action === 'run') {
    if (!(await sameSecret(req.headers.get('x-cron-secret') ?? '', env('CRON_SECRET')))) return json({ error: 'Forbidden' }, 403)
    return json(await run())
  }

  return json({ error: 'Unknown action' }, 400)
})
