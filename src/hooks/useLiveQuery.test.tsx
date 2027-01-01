import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearLiveQueryCache, fetchAll, PAGE_SIZE, useLiveQuery } from './useLiveQuery'

vi.mock('../lib/supabase', () => {
  const channel = { on: () => channel, subscribe: () => channel }
  return { supabase: { channel: () => channel, removeChannel: async () => {} } }
})

function useNames(key: string, household: string, fetcher: () => Promise<string[]>) {
  return useLiveQuery(key, household, ['lists'], fetcher, [] as string[])
}
const open = (key: string, household: string, fetcher: () => Promise<string[]>) => renderHook(() => useNames(key, household, fetcher))

describe('useLiveQuery', () => {
  beforeEach(() => clearLiveQueryCache())

  it('shows the last result straight away when a screen is opened again', async () => {
    const first = open('lists', 'h1', async () => ['Milk'])
    await waitFor(() => expect(first.result.current.data).toEqual(['Milk']))
    first.unmount()
    const again = open('lists', 'h1', () => new Promise(() => {}))
    expect(again.result.current.data).toEqual(['Milk'])
    expect(again.result.current.loading).toBe(false)
  })

  it('never shows one household’s data to another, or after sign-out', async () => {
    const first = open('lists', 'h1', async () => ['Milk'])
    await waitFor(() => expect(first.result.current.data).toEqual(['Milk']))
    first.unmount()
    expect(open('lists', 'h2', () => new Promise(() => {})).result.current.data).toEqual([])
    clearLiveQueryCache()
    expect(open('lists', 'h1', () => new Promise(() => {})).result.current.data).toEqual([])
  })

  it('ignores a request that finishes after sign-out', async () => {
    let finish: (v: string[]) => void = () => {}
    const first = open('lists', 'h1', () => new Promise((r) => (finish = r)))
    clearLiveQueryCache()
    await act(async () => finish(['Milk']))
    first.unmount()
    expect(open('lists', 'h1', () => new Promise(() => {})).result.current.data).toEqual([])
  })

  it('keeps the same data object when a refresh brings nothing new', async () => {
    const { result } = open('lists', 'h1', async () => ['Milk'])
    await waitFor(() => expect(result.current.data).toEqual(['Milk']))
    const before = result.current.data
    await act(() => result.current.refresh())
    expect(result.current.data).toBe(before)
  })
})

describe('fetchAll', () => {
  it('keeps going past the 1,000-row limit', async () => {
    const all = Array.from({ length: PAGE_SIZE + 359 }, (_, i) => i)
    const rows = await fetchAll<number>(async (from, to) => ({ data: all.slice(from, to + 1), error: null }))
    expect(rows).toEqual(all)
  })
})
