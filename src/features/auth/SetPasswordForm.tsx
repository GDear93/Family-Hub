import { useState, type FormEvent } from 'react'
import { Button, ErrorText, TextField } from '../../components/ui'
import { friendlyError, supabase } from '../../lib/supabase'
import { MIN_PASSWORD_LENGTH } from './SignInPage'

/** Sets a new password for the signed-in user (after a reset link, or from the Family page). */
export function SetPasswordForm({ onDone, submitLabel = 'Save new password' }: { onDone?: () => void; submitLabel?: string }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    if (password !== confirm) {
      setError("The passwords don't match.")
      return
    }
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(friendlyError(error))
    else {
      setSaved(true)
      setPassword('')
      setConfirm('')
      onDone?.()
    }
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <TextField id="new-password" label="New password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required value={password} onChange={(e) => setPassword(e.target.value)} hint={`At least ${MIN_PASSWORD_LENGTH} characters.`} />
      <TextField id="confirm-password" label="Confirm new password" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      <ErrorText>{error}</ErrorText>
      {saved && (
        <p role="status" className="text-sm text-green-800 night:text-green-400">
          Password saved.
        </p>
      )}
      <Button type="submit" disabled={busy || password.length < MIN_PASSWORD_LENGTH || !confirm}>
        {busy ? 'Saving…' : submitLabel}
      </Button>
    </form>
  )
}
