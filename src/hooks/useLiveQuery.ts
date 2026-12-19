import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

type Fetcher<T> = () => Promise<T>

/**
 * Runs `fetcher`, then re-runs it whenever any of `tables` changes for this household
 * (Supabase Realtime), and when the app comes back to the foreground — a wall iPad
 * can sleep and miss events. Simple and robust: every change triggers a refetch.
 */
export function useLiveQuery<T>(key: string, householdId: string | null | undefined, tables: string[], fetcher: Fetcher<T>, initial: T) {
  const [data, setData] = useState<T>(initial)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const fetcherRef = useRef(fetcher)
  useEffect(() => {
    fetcherRef.current = fetcher
  })

  const refresh = useCallback(async () => {
    try {
      const result = await fetcherRef.current()
      setData(result)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  const tablesKey = tables.join(',')

  useEffect(() => {
    if (!supabase || !householdId) return
    const client = supabase
    let timer: ReturnType<typeof setTimeout> | undefined
    const soon = () => {
      clearTimeout(timer)
      timer = setTimeout(() => void refresh(), 150)
    }

    void refresh()
    let channel = client.channel(`${key}:${householdId}`)
    for (const table of tablesKey.split(',')) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `household_id=eq.${householdId}` }, soon)
    }
    channel.subscribe()

    const onVisible = () => {
      if (document.visibilityState === 'visible') soon()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', soon)

    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', soon)
      void client.removeChannel(channel)
    }
  }, [key, householdId, tablesKey, refresh])

  return { data, setData, loading, error, refresh }
}

/** Throws Supabase errors so useLiveQuery can report them. */
export function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data as T
}
