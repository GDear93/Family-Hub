import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button, Card, ErrorText, TextField } from '../../components/ui'
import { friendlyError, supabase } from '../../lib/supabase'
import { APP_NAME } from '../../lib/brand'

interface Invite {
  email: string
  created_at: string
  signed_up: boolean
}

/**
 * Owner-only: which email addresses may create an account. Everyone else is refused
 * by the server, whatever the app does.
 */
export function AppAccess() {
  const [isAdmin, setIsAdmin] = useState(false)
  const [invites, setInvites] = useState<Invite[]>([])
  const [email, setEmail] = useState('')
  const [confirm, setConfirm] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.rpc('is_app_admin')
    if (data !== true) return
    setIsAdmin(true)
    const { data: list, error } = await supabase.rpc('list_signup_invites')
    if (error) setError(friendlyError(error))
    else setInvites((list as Invite[]) ?? [])
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      if (active) await load()
    })()
    return () => {
      active = false
    }
  }, [load])

  if (!isAdmin || !supabase) return null
  const client = supabase

  async function add(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await client.rpc('invite_signup', { p_email: email.trim() })
    setBusy(false)
    if (error) setError(/check constraint/i.test(error.message) ? "That doesn't look like an email address." : friendlyError(error))
    else {
      setEmail('')
      await load()
    }
  }

  async function remove(address: string) {
    if (confirm !== address) {
      setConfirm(address)
      return
    }
    setConfirm(null)
    const { error } = await client.rpc('revoke_signup_invite', { p_email: address })
    if (error) setError(friendlyError(error))
    await load()
  }

  return (
    <Card title="Who can sign up (only you see this)">
      <p className="text-slate-600 night:text-slate-400">{APP_NAME} is invite-only. Add someone's email here, then send them the web address. They choose “Create an account” with that email, then start their own household or join one with an invite code.</p>
      <form onSubmit={add} className="mt-4 flex flex-wrap items-end gap-2">
        <TextField id="invite-email" label="Email to allow" type="email" inputMode="email" autoCapitalize="none" className="min-w-0 flex-1" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Button type="submit" disabled={busy || !email.includes('@')}>
          {busy ? 'Adding…' : 'Allow'}
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
      {invites.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-200 night:divide-slate-800">
          {invites.map((i) => (
            <li key={i.email} className="flex flex-wrap items-center gap-3 py-2">
              <span className="min-w-0 flex-1 break-all">{i.email}</span>
              <span className={`text-sm ${i.signed_up ? 'text-green-700 night:text-green-400' : 'text-slate-500'}`}>{i.signed_up ? 'Signed up' : 'Not signed up yet'}</span>
              <Button variant="danger" onClick={() => void remove(i.email)}>
                {confirm === i.email ? 'Tap to remove' : 'Remove'}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-sm text-slate-500">Removing an email stops new sign-ups with it. It doesn't delete an account that already exists.</p>
    </Card>
  )
}
