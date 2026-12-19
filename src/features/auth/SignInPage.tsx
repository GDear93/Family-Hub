import { useState, type FormEvent } from 'react'
import { Button, Card, ErrorText, TextField } from '../../components/ui'
import { friendlyError, supabase } from '../../lib/supabase'

/**
 * Sign in with a one-time code sent by email.
 * A code (not a magic link) because on iPhone/iPad a link opens Safari, not the
 * Home Screen app, so the session would land in the wrong place.
 */
export function SignInPage() {
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function sendCode(e?: FormEvent) {
    e?.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } })
    setBusy(false)
    if (error) setError(friendlyError(error))
    else setStep('code')
  }

  async function verify(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.replace(/\s/g, ''), type: 'email' })
    setBusy(false)
    if (error) setError(friendlyError(error))
    // On success, AuthProvider picks up the new session and the app moves on.
  }

  return (
    <div className="safe-top flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-md">
        <h1 className="mb-6 text-center text-3xl font-semibold text-brand-800 night:text-slate-100">Family Hub</h1>
        <Card>
          {step === 'email' ? (
            <form onSubmit={sendCode} className="space-y-4">
              <h2 className="text-xl font-semibold">Sign in</h2>
              <p className="text-slate-600 night:text-slate-400">We'll email you a code. No password needed.</p>
              <TextField id="email" label="Email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              <ErrorText>{error}</ErrorText>
              <Button type="submit" className="w-full" disabled={busy || !email.includes('@')}>
                {busy ? 'Sending…' : 'Email me a code'}
              </Button>
            </form>
          ) : (
            <form onSubmit={verify} className="space-y-4">
              <h2 className="text-xl font-semibold">Check your email</h2>
              <p className="text-slate-600 night:text-slate-400">
                Enter the code sent to <strong>{email}</strong>. It can take a minute to arrive.
              </p>
              <TextField
                id="code"
                label="Code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9 ]*"
                maxLength={12}
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="[&_input]:text-center [&_input]:text-2xl [&_input]:tracking-[0.3em]"
              />
              <ErrorText>{error}</ErrorText>
              <Button type="submit" className="w-full" disabled={busy || code.replace(/\D/g, '').length < 6}>
                {busy ? 'Checking…' : 'Sign in'}
              </Button>
              <div className="flex justify-between gap-2">
                <Button variant="secondary" onClick={() => { setStep('email'); setCode(''); setError(null) }}>
                  Change email
                </Button>
                <Button variant="secondary" onClick={() => void sendCode()} disabled={busy}>
                  Send a new code
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>
    </div>
  )
}
