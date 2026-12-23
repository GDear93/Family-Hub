import { WeatherLocation } from './WeatherLocation'
import { Appearance } from './Appearance'
import { GoogleCalendar } from './GoogleCalendar'
import { DeviceNotifications, NotificationSettings } from './Notifications'
import { useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/context'
import { Button, Card, ErrorText, TextField, PageHeader } from '../../components/ui'
import { useHousehold } from '../../household/context'
import { SetPasswordForm } from '../auth/SetPasswordForm'
import { AppAccess } from './AppAccess'
import { YourData } from './YourData'
import { friendlyError, supabase } from '../../lib/supabase'
import { formatInviteCode, MEMBER_COLOURS, type Member } from '../../lib/types'
import { APP_NAME } from '../../lib/brand'

function ColourPicker({ value, onChange, label }: { value: string; onChange: (c: string) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {MEMBER_COLOURS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          onClick={() => onChange(c)}
          className={`h-11 w-11 rounded-full ring-offset-2 ${value === c ? 'ring-2 ring-slate-900 night:ring-white night:ring-offset-slate-900' : ''}`}
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  )
}

function MemberRow({ member, isMe, canManage, onChanged }: { member: Member; isMe: boolean; canManage: boolean; onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function setColour(colour: string) {
    if (!supabase) return
    const { error } = await supabase.from('members').update({ colour }).eq('id', member.id)
    if (error) setError(friendlyError(error))
    else await onChanged()
  }

  async function remove() {
    if (!supabase) return
    const { error } = await supabase.from('members').delete().eq('id', member.id)
    if (error) setError(friendlyError(error))
    else await onChanged()
  }

  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <span className="h-8 w-8 shrink-0 rounded-full" style={{ backgroundColor: member.colour }} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {member.display_name}
            {isMe && <span className="text-slate-500"> (you)</span>}
          </p>
          <p className="text-sm text-slate-500">{member.role === 'adult' ? (member.user_id ? 'Adult' : 'Adult, not joined yet') : 'Child'}</p>
        </div>
        {canManage && (
          <Button variant="secondary" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
            {editing ? 'Done' : 'Edit'}
          </Button>
        )}
      </div>
      {editing && (
        <div className="mt-3 space-y-3 pl-11">
          <ColourPicker label={`Colour for ${member.display_name}`} value={member.colour} onChange={(c) => void setColour(c)} />
          {!isMe && (
            <Button variant="danger" onClick={() => (confirmRemove ? void remove() : setConfirmRemove(true))}>
              {confirmRemove ? `Tap again to remove ${member.display_name}` : 'Remove from household'}
            </Button>
          )}
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </li>
  )
}

function AddChild({ householdId, onAdded }: { householdId: string; onAdded: () => Promise<void> }) {
  const [name, setName] = useState('')
  const [colour, setColour] = useState<string>(MEMBER_COLOURS[2])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.from('members').insert({ household_id: householdId, display_name: name.trim(), colour, role: 'child' })
    setBusy(false)
    if (error) setError(friendlyError(error))
    else {
      setName('')
      await onAdded()
    }
  }

  return (
    <form onSubmit={add} className="space-y-3">
      <p className="text-slate-600 night:text-slate-400">Children don't need an email. They appear on chores and the calendar.</p>
      <TextField id="child-name" label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
      <ColourPicker label="Colour" value={colour} onChange={setColour} />
      <ErrorText>{error}</ErrorText>
      <Button type="submit" disabled={busy || !name.trim()}>
        {busy ? 'Adding…' : 'Add child'}
      </Button>
    </form>
  )
}

function InviteAdult({ householdId }: { householdId: string }) {
  const [code, setCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function create() {
    if (!supabase) return
    setBusy(true)
    setError(null)
    const { data, error } = await supabase.rpc('create_invite', { p_household: householdId })
    setBusy(false)
    if (error) setError(friendlyError(error))
    else setCode(data as string)
  }

  async function share() {
    if (!code) return
    const text = `Join our ${APP_NAME}: open ${window.location.origin}, sign in with your email, choose "Join with a code" and enter ${formatInviteCode(code)}`
    if (navigator.share) await navigator.share({ text }).catch(() => undefined)
    else await navigator.clipboard?.writeText(text)
  }

  return (
    <div className="space-y-3">
      <p className="text-slate-600 night:text-slate-400">Each code works once and lasts 7 days. The other adult signs in with their own email and enters it.</p>
      {code ? (
        <>
          <p className="rounded-control bg-slate-100 py-4 text-center font-mono text-3xl tracking-widest night:bg-slate-800" data-testid="invite-code">
            {formatInviteCode(code)}
          </p>
          <div className="flex gap-2">
            <Button onClick={() => void share()}>Share</Button>
            <Button variant="secondary" onClick={() => void create()} disabled={busy}>
              New code
            </Button>
          </div>
        </>
      ) : (
        <Button onClick={() => void create()} disabled={busy}>
          {busy ? 'Creating…' : 'Create invite code'}
        </Button>
      )}
      <ErrorText>{error}</ErrorText>
    </div>
  )
}

export function FamilyPage() {
  const { configured, session, signOut } = useAuth()
  const { household, me, members, refresh, error } = useHousehold()
  const [notifyKey, setNotifyKey] = useState(0)

  if (!configured || !household || !me) {
    return (
      <div className="mx-auto max-w-3xl p-6 md:p-10">
        <PageHeader title="Family" section="family" />
        <p className="mt-2 text-slate-500">Connect the app to Supabase to manage your family.</p>
      </div>
    )
  }

  const isAdult = me.role === 'adult'

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6 md:p-10">
      <PageHeader title={household.name} section="family" subtitle={`Signed in as ${session?.user.email ?? ''}`} />
      <ErrorText>{error}</ErrorText>

      <Card title="Members">
        <ul className="divide-y divide-slate-200 night:divide-slate-800">
          {members.map((m) => (
            <MemberRow key={m.id} member={m} isMe={m.id === me.id} canManage={isAdult} onChanged={refresh} />
          ))}
        </ul>
      </Card>

      {isAdult && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="Invite another adult">
            <InviteAdult householdId={household.id} />
          </Card>
          <Card title="Add a child">
            <AddChild householdId={household.id} onAdded={refresh} />
          </Card>
        </div>
      )}

      <AppAccess />

      <Card title="Google Calendar">
        <GoogleCalendar householdId={household.id} isAdult={isAdult} />
      </Card>

      <Card title="Appearance">
        <Appearance />
      </Card>

      <Card title="Notifications">
        <div className="space-y-6">
          <DeviceNotifications householdId={household.id} onChanged={() => setNotifyKey((k) => k + 1)} />
          <NotificationSettings memberId={me.id} reloadKey={notifyKey} />
        </div>
      </Card>

      {isAdult && (
        <Card title="Weather">
          <WeatherLocation household={household} onSaved={() => void refresh()} />
        </Card>
      )}

      <Card title="Change your password">
        <SetPasswordForm />
      </Card>

      <Card title="Your data">
        <YourData household={household} isAdult={isAdult} onHouseholdDeleted={refresh} onAccountDeleted={signOut} />
      </Card>

      <Button variant="secondary" onClick={() => void signOut()}>
        Sign out
      </Button>
    </div>
  )
}
