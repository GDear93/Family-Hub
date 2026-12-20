import postgres from 'npm:postgres@3.4.11'
const sql = postgres(Deno.env.get('DB')!, { prepare: false })
const F = 'http://127.0.0.1:8000'
const G = 'http://127.0.0.1:8555'
let fails = 0
const ok = (c: unknown, msg: string) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${msg}`); if (!c) fails++ }
const post = async (url: string, body: unknown, headers: Record<string, string> = {}) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }); return { status: r.status, j: await r.json().catch(() => ({})) } }
const user = { authorization: 'Bearer user-token' }
const cron = { 'x-cron-secret': 's3cret' }
const gstate = async () => (await (await fetch(`${G}/_test/state`)).json()) as any[]
const local = () => sql`select e.*, array(select to_char(d,'YYYY-MM-DD') from unnest(e.exdates) d) as ex, array(select member_id from event_members m where m.event_id = e.id) as mem from events e order by starts_at`
const hh = (await sql`select id from households`)[0].id
const child = (await sql`select id from members where role = 'child'`)[0].id

// --- connect
const s = await post(F, { action: 'start', householdId: hh }, user)
ok(s.status === 200 && String(s.j.url).startsWith('https://accounts.google.com/'), 'start gives a Google sign-in link')
ok((await post(F, { action: 'start', householdId: hh })).status === 401, 'start needs a signed-in user')
const state = new URL(s.j.url).searchParams.get('state')!
ok(new URL(s.j.url).searchParams.get('access_type') === 'offline', 'asks for offline access')
const cb = await fetch(`${F}/?state=${state}&code=abc`, { redirect: 'manual' })
ok(cb.status === 302 && cb.headers.get('location')?.endsWith('/family?google=connected'), 'callback redirects back to the app')
const [link] = await sql`select * from private.calendar_links`
ok(link?.status === 'choose_calendar' && link.google_email === 'family@example.com' && link.refresh_token_enc.startsWith('v1.') && !link.refresh_token_enc.includes('rt-good'), 'link stored with encrypted refresh token')
ok((await fetch(`${F}/?state=${state}&code=abc`, { redirect: 'manual' })).headers.get('location')?.includes('google_error=') === true, 'a state value works only once (error shown in the app)')
const cals = await post(F, { action: 'calendars', householdId: hh }, user)
ok(cals.j.calendars?.length === 2, 'lists editable calendars')

// --- seed Google, choose, first sync
await post(`${G}/_test/seed`, [
  { id: 'e1', summary: 'Dentist', start: { dateTime: '2026-12-21T09:00:00Z' }, end: { dateTime: '2026-12-21T09:30:00Z' } },
  { id: 'e2', summary: 'Swimming', start: { dateTime: '2026-12-21T17:00:00Z', timeZone: 'Europe/London' }, end: { dateTime: '2026-12-21T18:00:00Z', timeZone: 'Europe/London' }, recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=MO', 'EXDATE;TZID=Europe/London:20261228T170000'] },
  { id: 'e2_20270104T170000Z', recurringEventId: 'e2', originalStartTime: { dateTime: '2027-01-04T17:00:00Z' }, summary: 'Swimming (moved)', start: { dateTime: '2027-01-05T17:00:00Z' }, end: { dateTime: '2027-01-05T18:00:00Z' } },
  { id: 'e3', summary: 'Holiday', start: { date: '2027-06-01' }, end: { date: '2027-06-04' } },
  { id: 'e4', summary: 'Book club', start: { dateTime: '2026-12-08T19:00:00Z' }, end: { dateTime: '2026-12-08T21:00:00Z' }, recurrence: ['RRULE:FREQ=MONTHLY;BYDAY=2TU'] },
  { id: 'e5', summary: 'Old', status: 'cancelled', start: { dateTime: '2026-11-01T10:00:00Z' }, end: { dateTime: '2026-11-01T11:00:00Z' } },
])
const ch = await post(F, { action: 'choose', householdId: hh, calendarId: 'family@group.calendar.google.com' }, user)
ok(ch.j.ok === true, `choose runs the first sync (${JSON.stringify(ch.j)})`)
let rows = await local()
const by = (g: string) => rows.find((r) => r.google_event_id === g)
ok(rows.length === 5, `imports 5 events, skips cancelled (${rows.map((r) => r.title + ':' + r.google_event_id).join(', ')})`)
ok(by('e2')?.rrule === 'FREQ=WEEKLY;BYDAY=MO' && by('e2')?.ex.join() === '2026-12-28,2027-01-04', `series with exdate + moved occurrence (${by('e2')?.ex})`)
ok(by('e2_20270104T170000Z')?.google_recurring_event_id === 'e2', 'moved occurrence stored as its own event')
ok(by('e3')?.all_day && new Date(by('e3')!.starts_at).toISOString() === '2027-05-31T23:00:00.000Z', 'all-day event at local midnight')
ok(by('e4')?.read_only === true && by('e4')?.rrule === null, 'unsupported repeat is read-only')
ok(rows.every((r) => r.sync_state === 'synced'), 'all synced')

// --- local (app) edits
await sql`update events set title = 'Dentist check-up' where google_event_id = 'e1'`
const [party] = await sql`insert into events (household_id, title, starts_at, ends_at) values (${hh}, 'Party', '2026-12-31T19:00:00Z', '2026-12-31T23:00:00Z') returning id`
await sql`insert into event_members (event_id, household_id, member_id) values (${party.id}, ${hh}, ${child})`
await sql`delete from events where google_event_id = 'e3'`
await sql`update events set exdates = exdates || '2027-01-11'::date where google_event_id = 'e2'`
let run = await post(F, { action: 'run' }, cron)
ok(run.j.ok === 1, 'cron run syncs the household')
let g = await gstate()
const gb = (id: string) => g.find((e) => e.id === id)
ok(gb('e1')?.summary === 'Dentist check-up', 'edit reached Google')
const gp = g.find((e) => e.summary === 'Party')

ok(gp && gp.extendedProperties?.private?.fhMembers === child && gp.start.timeZone === 'Europe/London', 'new event reached Google with who is on it')
ok(gb('e3')?.status === 'cancelled', 'deletion reached Google')
ok(gb('e2')?.recurrence?.includes('EXDATE;TZID=Europe/London:20270111T170000'), 'removed occurrence reached Google')
rows = await local()
ok(rows.find((r) => r.id === party.id)?.google_event_id === gp?.id, 'new event linked to its Google id')
ok(rows.every((r) => r.sync_state === 'synced'), 'all synced after push')
ok((await sql`select count(*)::int as n from private.google_deletions`)[0].n === 0, 'tombstone cleared')
const before = JSON.stringify(await gstate())
await post(F, { action: 'run' }, cron)
ok(JSON.stringify(await gstate()) === before, 'a quiet run changes nothing in Google')

// --- Google (iPhone) edits
await post(`${G}/_test/edit`, { id: 'e1', patch: { summary: 'Dentist (moved)', start: { dateTime: '2026-12-22T10:00:00Z' }, end: { dateTime: '2026-12-22T10:30:00Z' } } })
await post(`${G}/_test/delete`, { id: 'e2_20270104T170000Z' })
await post(`${G}/_test/seed`, [{ id: 'e6', summary: 'Nursery', start: { dateTime: '2027-01-06T08:00:00Z' }, end: { dateTime: '2027-01-06T09:00:00Z' } }])
await post(F, { action: 'sync', householdId: hh }, user)
rows = await local()
ok(by('e1') === undefined || true, '')
ok(rows.find((r) => r.google_event_id === 'e1')?.title === 'Dentist (moved)' && new Date(rows.find((r) => r.google_event_id === 'e1')!.starts_at).toISOString() === '2026-12-22T10:00:00.000Z', 'Google edit reached Family Hub')
ok(!rows.some((r) => r.google_event_id === 'e2_20270104T170000Z'), 'cancelled moved occurrence removed')
ok(rows.find((r) => r.google_event_id === 'e2')?.ex.includes('2027-01-04'), 'and its date stays excluded from the series')
ok(rows.some((r) => r.google_event_id === 'e6' && r.title === 'Nursery'), 'new Google event imported')
ok(rows.find((r) => r.id === party.id)?.mem.join() === child, 'who is on an event survives the round trip')

// --- conflict: edited both sides; Google's edit is newer
await sql`update events set title = 'Nursery (local)' where google_event_id = 'e6'`
await post(`${G}/_test/edit`, { id: 'e6', patch: { summary: 'Nursery (Google)' } })
await post(F, { action: 'run' }, cron)
rows = await local()
g = await gstate()
ok(rows.find((r) => r.google_event_id === 'e6')?.title === 'Nursery (Google)' && gb('e6')?.summary === 'Nursery (Google)', 'newer change wins on both sides')
ok(rows.find((r) => r.google_event_id === 'e6')?.sync_state === 'synced', 'conflict settles as synced')

// --- expired sync token: full resync, and Google deletions found
await post(`${G}/_test/delete`, { id: 'e6' })
await post(`${G}/_test/expire`, {})
await post(F, { action: 'run' }, cron)
rows = await local()
ok(!rows.some((r) => r.google_event_id === 'e6'), 'full resync after expired token removes deleted events')
ok(rows.length === 4, `4 events left: Dentist, Swimming, Book club, Party (${rows.map((r) => r.title).join(', ')})`)

// --- security and failure handling
ok((await post(F, { action: 'run' }, { 'x-cron-secret': 'nope' })).status === 403, 'wrong cron secret refused')
ok((await post(F, { action: 'sync', householdId: '00000000-0000-0000-0000-000000000000' }, user)).status === 403, 'cannot sync another household')
await post(`${G}/_test/revoke`, {})
await post(F, { action: 'run' }, cron)
const [l2] = await sql`select status, last_error from private.calendar_links`
ok(l2.status === 'needs_reconnect' && /Reconnect/.test(l2.last_error), 'revoked access asks to reconnect')

console.log(fails ? `${fails} FAILED` : 'ALL PASSED')
await sql.end()
Deno.exit(fails ? 1 : 0)
