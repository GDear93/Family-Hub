import type { ReactNode } from 'react'
import { useAuth } from '../auth/context'
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage'
import { SignInPage } from '../features/auth/SignInPage'
import { OnboardingPage } from '../features/onboarding/OnboardingPage'
import { useHousehold } from '../household/context'
import { Button, FullScreenMessage } from './ui'

/**
 * Decides what to show: offline preview → app; reset link → new password; signed out → sign-in;
 * no household yet → onboarding; otherwise the app.
 */
export function Gate({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const household = useHousehold()

  if (!auth.configured) return <>{children}</>
  if (auth.loading) return <FullScreenMessage>Loading…</FullScreenMessage>
  if (auth.recovering && auth.session) return <ResetPasswordPage onDone={auth.clearRecovery} />
  if (!auth.session) return <SignInPage />
  if (household.loading && !household.household) return <FullScreenMessage>Loading your family…</FullScreenMessage>
  if (household.error && !household.household) {
    return (
      <FullScreenMessage>
        <div className="space-y-4 text-center">
          <p>{household.error}</p>
          <Button onClick={() => void household.refresh()}>Try again</Button>
        </div>
      </FullScreenMessage>
    )
  }
  if (!household.household) return <OnboardingPage />
  return <>{children}</>
}
