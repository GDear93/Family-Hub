// Fake Google Calendar + OAuth + Supabase auth, for testing the google-calendar function.
type Ev = Record<string, any>
const events = new Map<string, Ev>()
let seq = 100
let expireNext = false
let revoked = false
const now = () => new Date(Date.now() + seq * 1000).toISOString()
const touch = (e: Ev) => { seq++; e.seq = seq; e.etag = `"${seq}"`; e.updated = now(); return e }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } })
const pub = (e: Ev) => { const { seq: _s, ...rest } = e; return rest }
function merge(target: Ev, patch: Ev) {
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete target[k]
    else if (k === 'start' || k === 'end') { target[k] = { ...v }; for (const kk of Object.keys(target[k])) if (target[k][kk] === null) delete target[k][kk] }
    else if (k === 'extendedProperties') target[k] = { private: { ...(target[k]?.private ?? {}), ...(v.private ?? {}) } }
    else target[k] = v
  }
}
Deno.serve({ port: 8555, onListen() {} }, async (req) => {
  const url = new URL(req.url)
  const p = url.pathname
  if (p === '/token') {
    const f = new URLSearchParams(await req.text())
    if (f.get('grant_type') === 'refresh_token') return revoked ? json({ error: 'invalid_grant' }, 400) : json({ access_token: 'at', expires_in: 3600 })
    const idt = `x.${btoa(JSON.stringify({ email: 'family@example.com' })).replace(/=+$/, '')}.y`
    return json({ access_token: 'at', refresh_token: 'rt-good', id_token: idt, expires_in: 3600 })
  }
  if (p === '/auth/v1/user') return req.headers.get('authorization') === 'Bearer user-token' ? json({ id: '00000000-0000-0000-0000-0000000000a1' }) : json({}, 401)
  if (p === '/_test/seed') { for (const e of await req.json()) events.set(e.id, touch({ status: 'confirmed', ...e })); return json({ ok: true }) }
  if (p === '/_test/edit') { const { id, patch } = await req.json(); const e = events.get(id); merge(e!, patch); touch(e!); return json(pub(e!)) }
  if (p === '/_test/delete') { const { id } = await req.json(); const e = events.get(id)!; e.status = 'cancelled'; touch(e); return json({}) }
  if (p === '/_test/state') return json([...events.values()].map(pub))
  if (p === '/_test/expire') { expireNext = true; return json({}) }
  if (p === '/_test/revoke') { revoked = true; return json({}) }
  if (req.headers.get('authorization') !== 'Bearer at' || revoked) return json({ error: 'unauth' }, 401)
  if (p === '/calendar/v3/users/me/calendarList') return json({ items: [{ id: 'family@group.calendar.google.com', summary: 'Family' }, { id: 'me@example.com', summary: 'Me', primary: true }] })
  const m = p.match(/^\/calendar\/v3\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/)
  if (!m) return json({ error: 'no route ' + p }, 404)
  const id = m[2] && decodeURIComponent(m[2])
  if (req.method === 'GET' && !id) {
    const st = url.searchParams.get('syncToken')
    if (st && expireNext) { expireNext = false; return json({ error: 'gone' }, 410) }
    const since = st ? Number(st.slice(4)) : -1
    let list = [...events.values()].filter((e) => e.seq > since).filter((e) => st || url.searchParams.get('showDeleted') === 'true' || e.status !== 'cancelled').sort((a, b) => a.seq - b.seq)
    const start = Number(url.searchParams.get('pageToken') ?? 0)
    const page = list.slice(start, start + 3)
    const more = start + 3 < list.length
    return json({ items: page.map(pub), ...(more ? { nextPageToken: String(start + 3) } : { nextSyncToken: `tok-${seq}` }) })
  }
  if (req.method === 'POST' && !id) { const b = await req.json(); const e = touch({ id: 'g' + crypto.randomUUID().slice(0, 8), status: 'confirmed', ...b }); events.set(e.id, e); return json(pub(e)) }
  const e = id ? events.get(id) : undefined
  if (!e) return json({ error: 'not found' }, 404)
  if (req.method === 'PATCH') {
    const im = req.headers.get('if-match'); if (im && im !== e.etag) return json({ error: 'precondition' }, 412)
    merge(e, await req.json()); touch(e); return json(pub(e))
  }
  if (req.method === 'DELETE') { if (e.status === 'cancelled') return json({}, 410); e.status = 'cancelled'; touch(e); return new Response(null, { status: 204 }) }
  return json({ error: 'bad' }, 400)
})
