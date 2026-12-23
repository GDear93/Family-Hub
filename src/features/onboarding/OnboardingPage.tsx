import { useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/context'
import { Button, Card, ErrorText, TextField } from '../../components/ui'
import { useHousehold } from '../../household/context'
import { friendlyError, supabase } from '../../lib/supabase'
import { APP_NAME } from '../../lib/brand'

/** Shown after sign-in when the user doesn't belong to a household yet. */
export function OnboardingPage() {
  const { session, signOut } = useAuth()
  const { refresh } = useHousehold()
  const [name, setName] = useState('')
  const [householdName, setHouseholdName] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<'create' | 'join' | null>(null)
  const [error, setError] = useState<{ create?: string; join?: string }>({})

  async function create(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy('create')
    setError({})
    const { error } = await supabase.rpc('create_household', { p_name: householdName.trim(), p_display_name: name.trim() })
    setBusy(null)
    if (error) setError({ create: friendlyError(error) })
    else await refresh()
  }

  async function join(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy('join')
    setError({})
    const { error } = await supabase.rpc('accept_invite', { p_code: code, p_display_name: name.trim() })
    setBusy(null)
    if (error) setError({ join: friendlyError(error) })
    else await refresh()
  }

  const nameOk = name.trim().length > 0

  return (
    <div className="safe-top mx-auto max-w-3xl p-6 md:p-10">
      <h1 className="text-3xl font-semibold">Welcome to {APP_NAME}</h1>
      <p className="mt-2 text-slate-600 night:text-slate-400">Signed in as {session?.user.email}.</p>

      <TextField id="display-name" label="Your name" hint="How you'll appear to the family, e.g. George or Dad." className="mt-6 max-w-sm" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Card title="Start a new household">
          <form onSubmit={create} className="space-y-4">
            <p className="text-slate-600 night:text-slate-400">For the first person setting up the family.</p>
            <TextField id="household-name" label="Household name" placeholder="e.g. The Dear family" value={householdName} onChange={(e) => setHouseholdName(e.target.value)} maxLength={80} required />
            <ErrorText>{error.create}</ErrorText>
            <Button type="submit" className="w-full" disabled={!nameOk || !householdName.trim() || busy !== null}>
              {busy === 'create' ? 'Creating…' : 'Create household'}
            </Button>
          </form>
        </Card>

        <Card title="Join with a code">
          <form onSubmit={join} className="space-y-4">
            <p className="text-slate-600 night:text-slate-400">Someone already set it up? Ask them for an invite code from the Family page.</p>
            <TextField id="invite-code" label="Invite code" autoCapitalize="characters" autoComplete="off" placeholder="ABCDE 23456" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={14} required />
            <ErrorText>{error.join}</ErrorText>
            <Button type="submit" className="w-full" disabled={!nameOk || code.replace(/[^A-Z0-9]/gi, '').length < 10 || busy !== null}>
              {busy === 'join' ? 'Joining…' : 'Join household'}
            </Button>
          </form>
        </Card>
      </div>

      <Button variant="secondary" className="mt-8" onClick={() => void signOut()}>
        Sign out
      </Button>
    </div>
  )
}
