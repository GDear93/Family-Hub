import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from '../auth/context'
import { HouseholdContext, type HouseholdState } from '../household/context'

const fakeSession = { user: { id: 'user-1', email: 'george@example.test' } } as unknown as Session

export function Providers({ auth = {}, household = {}, children }: { auth?: Partial<AuthState>; household?: Partial<HouseholdState>; children: ReactNode }) {
  const a: AuthState = { configured: true, loading: false, session: fakeSession, recovering: false, clearRecovery: () => {}, signOut: async () => {}, ...auth }
  const h: HouseholdState = { loading: false, error: null, household: null, me: null, members: [], refresh: async () => {}, ...household }
  return (
    <AuthContext.Provider value={a}>
      <HouseholdContext.Provider value={h}>{children}</HouseholdContext.Provider>
    </AuthContext.Provider>
  )
}
