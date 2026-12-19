import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/context'
import { friendlyError, supabase } from '../lib/supabase'
import type { Household, Member } from '../lib/types'
import { HouseholdContext, type HouseholdState } from './context'

const MEMBER_COLUMNS = 'id, household_id, user_id, display_name, colour, role'

type Loaded = { userId: string | null; error: string | null; household: Household | null; me: Member | null; members: Member[] }

const empty = (userId: string | null, error: string | null = null): Loaded => ({ userId, error, household: null, me: null, members: [] })

/**
 * Fetches the user's household and its members.
 * A user can technically belong to several households; for now the oldest membership wins.
 */
async function fetchHousehold(userId: string | null): Promise<Loaded> {
  if (!supabase || !userId) return empty(userId)

  const { data: mine, error: mineError } = await supabase
    .from('members')
    .select(`${MEMBER_COLUMNS}, household:households(id, name, timezone, location_name, latitude, longitude)`)
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (mineError) return empty(userId, friendlyError(mineError))
  if (!mine) return empty(userId)

  const { household, ...me } = mine as unknown as Member & { household: Household }
  const { data: members, error: membersError } = await supabase
    .from('members')
    .select(MEMBER_COLUMNS)
    .eq('household_id', household.id)
    .order('role', { ascending: true })
    .order('created_at', { ascending: true })

  return {
    userId,
    error: membersError ? friendlyError(membersError) : null,
    household,
    me,
    members: (members as Member[] | null) ?? [me],
  }
}

export function HouseholdProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const userId = session?.user.id ?? null
  const [loaded, setLoaded] = useState<Loaded | null>(null)

  useEffect(() => {
    let active = true
    void fetchHousehold(userId).then((result) => {
      if (active) setLoaded(result)
    })
    return () => {
      active = false
    }
  }, [userId])

  const refresh = useCallback(async () => {
    setLoaded(await fetchHousehold(userId))
  }, [userId])

  const value = useMemo<HouseholdState>(() => {
    // Data from a previous user (or not loaded yet) counts as loading.
    const current = loaded && loaded.userId === userId ? loaded : null
    return {
      loading: current === null,
      error: current?.error ?? null,
      household: current?.household ?? null,
      me: current?.me ?? null,
      members: current?.members ?? [],
      refresh,
    }
  }, [loaded, userId, refresh])

  return <HouseholdContext.Provider value={value}>{children}</HouseholdContext.Provider>
}
