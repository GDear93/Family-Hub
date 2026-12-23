import { useCallback, useEffect, useState } from 'react'
import { Button, ErrorText } from '../../components/ui'
import { chooseGoogleCalendar, disconnectGoogle, googleStatus, listGoogleCalendars, startGoogleConnect, syncGoogleNow, type GoogleStatus } from '../../lib/googleSync'
import { APP_NAME } from '../../lib/brand'

function ago(iso: string | null): string {
  if (!iso) return 'not yet'
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const h = Math.round(mins / 60)
  return h < 24 ? `${h} hour${h === 1 ? '' : 's'} ago` : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
}

/** Connect the household's calendar to one Google calendar (two-way). */
export function GoogleCalendar({ householdId, isAdult }: { householdId: string; isAdult: boolean }) {
  const [status, setStatus] = useState<GoogleStatus | null | undefined>(undefined)
  const [calendars, setCalendars] = useState<{ id: string; name: string; primary: boolean }[] | null>(null)
  const [picked, setPicked] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  // Errors from Google's sign-in come back as ?google_error=… on the Family page.
  const [error, setError] = useState<string | null>(() => new URLSearchParams(window.location.search).get('google_error'))

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.has('google_error') || params.has('google')) {
      params.delete('google_error')
      params.delete('google')
      const q = params.toString()
      window.history.replaceState(null, '', `${window.location.pathname}${q ? `?${q}` : ''}`)
    }
  }, [])

  const load = useCallback(() => {
    googleStatus(householdId)
      .then(setStatus)
      .catch((err: Error) => {
        setStatus(null)
        setError(err.message)
      })
  }, [householdId])

  useEffect(() => {
    load()
    const onVisible = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  useEffect(() => {
    if (status?.status !== 'choose_calendar' || !isAdult) return
    let cancelled = false
    listGoogleCalendars(householdId)
      .then(({ calendars }) => {
        if (cancelled) return
        setCalendars(calendars)
        setPicked((p) => p || calendars.find((c) => /family/i.test(c.name))?.id || calendars[0]?.id || '')
      })
      .catch((err: Error) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [status?.status, householdId, isAdult])

  async function act(fn: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    }
    setBusy(false)
    load()
  }

  const connect = () =>
    act(async () => {
      const { url } = await startGoogleConnect(householdId)
      window.location.href = url
    })

  if (status === undefined) return <p>Checking…</p>

  if (!status) {
    return (
      <div className="space-y-3">
        <p>Keep {APP_NAME} and your family Google calendar in step: changes on either side show on the other, and on your iPhones’ Calendar app.</p>
        {isAdult ? (
          <Button onClick={() => void connect()} disabled={busy}>
            {busy ? 'Opening Google…' : 'Connect Google Calendar'}
          </Button>
        ) : (
          <p className="text-sm text-slate-500">An adult in the family can connect it.</p>
        )}
        <ErrorText>{error}</ErrorText>
      </div>
    )
  }

  if (status.status === 'choose_calendar') {
    return (
      <div className="space-y-3">
        <p>Signed in to Google as {status.google_email ?? 'your account'}. Which calendar should {APP_NAME} use?</p>
        {!isAdult && <p className="text-sm text-slate-500">An adult needs to finish this step.</p>}
        {isAdult && calendars === null && <p>Loading calendars…</p>}
        {isAdult && calendars && (
          <>
            <div role="radiogroup" aria-label="Google calendar" className="space-y-2">
              {calendars.map((c) => (
                <label key={c.id} className={`flex min-h-11 items-center gap-3 rounded-control px-3 ring-1 ${picked === c.id ? 'bg-brand-50 ring-brand-500 night:bg-slate-800' : 'ring-slate-200 night:ring-slate-700'}`}>
                  <input type="radio" name="gcal" className="h-5 w-5" checked={picked === c.id} onChange={() => setPicked(c.id)} />
                  <span className="font-medium">{c.name}</span>
                  {c.primary && <span className="text-sm text-slate-500">(personal)</span>}
                </label>
              ))}
            </div>
            <Button onClick={() => void act(() => chooseGoogleCalendar(householdId, picked))} disabled={busy || !picked}>
              {busy ? 'Copying your calendar in…' : 'Use this calendar'}
            </Button>
          </>
        )}
        <ErrorText>{error}</ErrorText>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {status.status === 'needs_reconnect' ? (
        <p className="rounded-control bg-amber-50 p-3 text-amber-900 night:bg-amber-950 night:text-amber-200">Google stopped letting {APP_NAME} in (access removed or expired). Reconnect to carry on syncing.</p>
      ) : (
        <p>
          Syncing with <strong>{status.calendar_name}</strong>
          {status.google_email ? ` (${status.google_email})` : ''}. Last synced {ago(status.last_synced_at)}; it checks every 2 minutes.
        </p>
      )}
      {status.last_error && status.status !== 'needs_reconnect' && <p className="text-sm text-amber-700 night:text-amber-300">{status.last_error}</p>}
      <div className="flex flex-wrap gap-2">
        {status.status === 'needs_reconnect' ? (
          isAdult && (
            <Button onClick={() => void connect()} disabled={busy}>
              Reconnect Google
            </Button>
          )
        ) : (
          <Button variant="secondary" onClick={() => void act(() => syncGoogleNow(householdId))} disabled={busy}>
            {busy ? 'Syncing…' : 'Sync now'}
          </Button>
        )}
        {isAdult && (
          <Button variant="danger" onClick={() => (confirm ? void act(async () => { await disconnectGoogle(householdId); setConfirm(false) }) : setConfirm(true))} disabled={busy}>
            {confirm ? 'Tap to disconnect' : 'Disconnect'}
          </Button>
        )}
      </div>
      {confirm && <p className="text-sm text-slate-500">Events from Google will disappear from {APP_NAME} (they stay in Google and come back if you reconnect).</p>}
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
