import { useCallback, useEffect, useState } from 'react'
import { Button, ErrorText } from '../../components/ui'
import { disablePush, enablePush, isIos, pushState, sendTestPush, type PushState } from '../../lib/push'
import { friendlyError, supabase } from '../../lib/supabase'
import { APP_NAME } from '../../lib/brand'

interface Settings {
  member_id: string
  morning_time: string | null
  evening_time: string | null
  event_reminders: boolean
}

function times(fromHour: number, toHour: number): string[] {
  const out: string[] = []
  for (let m = fromHour * 60; m <= toHour * 60; m += 15) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  return out
}
const MORNING_TIMES = times(5, 11)
const EVENING_TIMES = times(16, 22)

function Toggle({ id, label, checked, onChange, children }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-3">
      <label htmlFor={id} className="flex flex-1 items-center gap-3">
        <input id={id} type="checkbox" className="h-6 w-6" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="text-base">{label}</span>
      </label>
      {children}
    </div>
  )
}

function TimeSelect({ id, label, value, options, onChange }: { id: string; label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <select id={id} aria-label={label} className="min-h-11 rounded-control border border-slate-300 bg-surface px-3 text-base night:border-slate-700 night:bg-slate-900" value={value} onChange={(e) => onChange(e.target.value)}>
      {!options.includes(value) && <option value={value}>{value}</option>}
      {options.map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
    </select>
  )
}

/** Each person's choices, shared by all their devices. */
export function NotificationSettings({ memberId, reloadKey }: { memberId: string; reloadKey: number }) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    let cancelled = false
    void supabase
      .from('notification_settings')
      .select('member_id, morning_time, evening_time, event_reminders')
      .eq('member_id', memberId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setSettings(data as Settings | null)
      })
    return () => {
      cancelled = true
    }
  }, [memberId, reloadKey])

  async function change(patch: Partial<Settings>) {
    if (!supabase || !settings) return
    const next = { ...settings, ...patch }
    setSettings(next)
    setError(null)
    const { error } = await supabase.from('notification_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('member_id', memberId)
    if (error) {
      setError(friendlyError(error))
      setSettings(settings)
    }
  }

  if (!settings) return <p className="text-sm text-slate-500">Turn notifications on for a device to choose what you get.</p>
  const hhmm = (t: string | null, fallback: string) => (t ?? fallback).slice(0, 5)

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">What to send me</h3>
      <Toggle id="n-morning" label="Morning summary" checked={settings.morning_time != null} onChange={(on) => void change({ morning_time: on ? '07:30' : null })}>
        {settings.morning_time != null && <TimeSelect id="n-morning-time" label="Morning summary time" value={hhmm(settings.morning_time, '07:30')} options={MORNING_TIMES} onChange={(v) => void change({ morning_time: v })} />}
      </Toggle>
      <Toggle id="n-evening" label="Evening reminder of chores not done" checked={settings.evening_time != null} onChange={(on) => void change({ evening_time: on ? '19:00' : null })}>
        {settings.evening_time != null && <TimeSelect id="n-evening-time" label="Evening reminder time" value={hhmm(settings.evening_time, '19:00')} options={EVENING_TIMES} onChange={(v) => void change({ evening_time: v })} />}
      </Toggle>
      <Toggle id="n-events" label="Event reminders" checked={settings.event_reminders} onChange={(on) => void change({ event_reminders: on })} />
      <p className="text-sm text-slate-500">Set how early to be reminded on each event in the calendar. These choices apply to all your devices.</p>
      <ErrorText>{error}</ErrorText>
    </div>
  )
}

/** Turn notifications on or off for this device, and send a test. */
export function DeviceNotifications({ householdId, onChanged }: { householdId: string; onChanged: () => void }) {
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const check = useCallback(() => {
    pushState()
      .then(setState)
      .catch(() => setState('unsupported'))
  }, [])
  useEffect(check, [check])

  async function act(fn: () => Promise<string | void>) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const msg = await fn()
      if (msg) setMessage(msg)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    }
    setBusy(false)
    check()
    onChanged()
  }

  if (state === null) return <p>Checking this device…</p>

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">This device</h3>
      {state === 'needs-install' && (
        <p>
          To get notifications on this {isIos() ? 'iPhone or iPad' : 'device'}, open {APP_NAME} from its Home Screen icon. In Safari, tap Share, then <strong>Add to Home Screen</strong>. Needs iOS 16.4 or later.
        </p>
      )}
      {state === 'unsupported' && <p>This browser can’t receive notifications. On an iPhone or iPad, use the Home Screen app (iOS 16.4 or later).</p>}
      {state === 'denied' && (
        <p>
          Notifications are blocked for {APP_NAME} on this device. {isIos() ? `Go to Settings → Notifications → ${APP_NAME} and turn on Allow Notifications` : 'Allow them in your browser’s site settings'}, then come back here.
        </p>
      )}
      {state === 'off' && (
        <>
          <p>Notifications are off on this device.</p>
          <Button disabled={busy} onClick={() => void act(async () => { await enablePush(householdId); return 'Notifications are on. Send a test to check.' })}>
            {busy ? 'Turning on…' : 'Turn on notifications'}
          </Button>
        </>
      )}
      {state === 'on' && (
        <>
          <p>Notifications are on for this device.</p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  const r = await sendTestPush()
                  return r.sent ? `Test sent to ${r.sent} device${r.sent === 1 ? '' : 's'}. It should arrive within a minute.` : 'No test could be sent. Try turning notifications off and on again.'
                })
              }
            >
              Send a test
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => void act(async () => { await disablePush(); return 'Notifications are off on this device.' })}>
              Turn off on this device
            </Button>
          </div>
        </>
      )}
      {message && <p className="text-sm text-slate-600 night:text-slate-300">{message}</p>}
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
