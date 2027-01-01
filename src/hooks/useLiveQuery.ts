import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

type Fetcher<T> = () => Promise<T>

/** Last result of each query, so going back to a screen shows it straight away while it refreshes. */
const cache = new Map<string, unknown>()
/** Goes up when the cache is emptied, so a request still in flight can't refill it. */
let generation = 0

/** Forgets everything loaded so far. Called on sign-out, so nothing carries over to the next person. */
export function clearLiveQueryCache() {
  cache.clear()
  generation += 1
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

/**
 * Runs `fetcher`, then re-runs it whenever any of `tables` changes for this household
 * (Supabase Realtime), and when the app comes back to the foreground — a wall iPad
 * can sleep and miss events. Simple and robust: every change triggers a refetch.
 */
export function useLiveQuery<T>(key: string, householdId: string | null | undefined, tables: string[], fetcher: Fetcher<T>, initial: T) {
  const cacheKey = `${key}:${householdId ?? ''}`
  const [data, setData] = useState<T>(() => (cache.get(cacheKey) as T | undefined) ?? initial)
  const [loading, setLoading] = useState(() => !cache.has(cacheKey))
  const [error, setError] = useState<string | null>(null)
  const fetcherRef = useRef(fetcher)
  const keyRef = useRef(cacheKey)
  useEffect(() => {
    fetcherRef.current = fetcher
    keyRef.current = cacheKey
  })

  const refresh = useCallback(async () => {
    const forKey = keyRef.current
    const startedIn = generation
    try {
      const result = await fetcherRef.current()
      if (startedIn !== generation) return
      cache.set(forKey, result)
      // The screen has moved on (e.g. to another week): keep the result, don't show it.
      if (forKey !== keyRef.current) return
      // Nothing new: keep the same object so the screen isn't redrawn for no reason.
      setData((current) => (same(current, result) ? current : result))
      setError(null)
    } catch (e) {
      if (forKey === keyRef.current) setError(e instanceof Error ? e.message : String(e))
    } finally {
      if (forKey === keyRef.current) setLoading(false)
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

    const saved = cache.get(cacheKey) as T | undefined
    if (saved !== undefined) setData(saved)
    void refresh()
    let channel = client.channel(cacheKey)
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
  }, [cacheKey, householdId, tablesKey, refresh])

  return { data, setData, loading, error, refresh }
}

/** Supabase returns at most this many rows per request. */
export const PAGE_SIZE = 1000

/** Loads every row of a query, a page at a time. `page` must use a stable order. */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const next = unwrap(await page(rows.length, rows.length + PAGE_SIZE - 1)) ?? []
    rows.push(...next)
    if (next.length < PAGE_SIZE) return rows
  }
}

/** Throws Supabase errors so useLiveQuery can report them. */
export function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data as T
}
