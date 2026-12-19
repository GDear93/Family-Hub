import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'

export interface AuthState {
  /** False when the build has no Supabase settings (offline preview). */
  configured: boolean
  loading: boolean
  session: Session | null
  /** True after opening a password-reset link, until a new password is saved. */
  recovering: boolean
  clearRecovery: () => void
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
