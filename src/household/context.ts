import { createContext, useContext } from 'react'
import type { Household, Member } from '../lib/types'

export interface HouseholdState {
  loading: boolean
  error: string | null
  household: Household | null
  /** The signed-in user's own member row in the household. */
  me: Member | null
  members: Member[]
  refresh: () => Promise<void>
}

export const HouseholdContext = createContext<HouseholdState | null>(null)

export function useHousehold(): HouseholdState {
  const ctx = useContext(HouseholdContext)
  if (!ctx) throw new Error('useHousehold must be used inside <HouseholdProvider>')
  return ctx
}
