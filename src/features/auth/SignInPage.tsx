import { useState, type FormEvent } from 'react'
import { Button, Card, ErrorText, TextField } from '../../components/ui'
import { friendlyError, supabase } from '../../lib/supabase'
import { APP_NAME } from '../../lib/brand'

export const MIN_PASSWORD_LENGTH = 8

type Mode = 'sign-in' | 'sign-up' | 'forgot'

const titles: Record<Mode, string> = { 'sign-in': 'Sign in', 'sign-up': 'Create an account', forgot: 'Reset your password' }

/**
 * Email + password sign-in. No emails are sent for sign-in or sign-up
 * ("Confirm email" is off in Supabase); only a forgotten password sends one.
 */
export function SignInPage() {
  const [mode, setMode] = useState<Mode>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
    setNotice(null)
    setPassword('')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError(null)
    setNotice(null)
    const cleanEmail = email.trim()

    if (mode === 'sign-in') {
      const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password })
      if (error) setError(friendlyError(error))
    } else if (mode === 'sign-up') {
      const { data, error } = await supabase.auth.signUp({ email: cleanEmail, password })
      if (error) setError(friendlyError(error))
      // With "Confirm email" on, Supabase returns no session and emails a link instead.
      else if (!data.session) setNotice('Check your email to confirm your account, then sign in here.')
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo: `${window.location.origin}/` })
      if (error) setError(friendlyError(error))
      else setNotice('If that email has an account, a reset link is on its way. Open it, choose a new password, then sign in here.')
    }
    // On success, AuthProvider picks up the new session and the app moves on.
    setBusy(false)
  }

  const emailOk = email.includes('@')
  const passwordOk = mode === 'forgot' || password.length >= (mode === 'sign-up' ? MIN_PASSWORD_LENGTH : 1)

  return (
    <div className="safe-top flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-md">
        <h1 className="mb-6 text-center text-3xl font-semibold text-brand-800 night:text-slate-100">{APP_NAME}</h1>
        <Card>
          <form onSubmit={submit} className="space-y-4">
            <h2 className="text-xl font-semibold">{titles[mode]}</h2>
            {mode === 'sign-up' && <p className="text-slate-600 night:text-slate-400">{APP_NAME} is invite-only. Use the email address you were invited with.</p>}
            <TextField id="email" label="Email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} />
            {mode !== 'forgot' && (
              <TextField
                id="password"
                label="Password"
                type="password"
                autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                minLength={mode === 'sign-up' ? MIN_PASSWORD_LENGTH : undefined}
                hint={mode === 'sign-up' ? `At least ${MIN_PASSWORD_LENGTH} characters. Your iPhone can suggest and save one.` : undefined}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            )}
            <ErrorText>{error}</ErrorText>
            {notice && (
              <p role="status" className="text-sm text-green-800 night:text-green-400">
                {notice}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={busy || !emailOk || !passwordOk}>
              {busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : mode === 'sign-up' ? 'Create account' : 'Email me a reset link'}
            </Button>
          </form>

          <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-4 night:border-slate-800">
            {mode === 'sign-in' ? (
              <>
                <Button variant="secondary" onClick={() => switchMode('sign-up')}>
                  New here? Create an account
                </Button>
                <Button variant="secondary" onClick={() => switchMode('forgot')}>
                  Forgot password
                </Button>
              </>
            ) : (
              <Button variant="secondary" onClick={() => switchMode('sign-in')}>
                Back to sign in
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}
