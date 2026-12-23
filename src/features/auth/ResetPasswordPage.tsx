import { Card } from '../../components/ui'
import { SetPasswordForm } from './SetPasswordForm'
import { APP_NAME } from '../../lib/brand'

/**
 * Shown when someone opens a password-reset link. On iPhone that link opens in Safari,
 * so after saving they go back to the Home Screen app and sign in with the new password.
 */
export function ResetPasswordPage({ onDone }: { onDone: () => void }) {
  return (
    <div className="safe-top flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-md">
        <h1 className="mb-6 text-center text-3xl font-semibold text-brand-800 night:text-slate-100">{APP_NAME}</h1>
        <Card title="Choose a new password">
          <SetPasswordForm onDone={onDone} />
          <p className="mt-4 text-sm text-slate-500">If you use the app from your Home Screen, open it there afterwards and sign in with the new password.</p>
        </Card>
      </div>
    </div>
  )
}
