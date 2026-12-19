import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Providers } from '../../test/fakes'
import { ListsPage } from './ListsPage'

const makeFakeSupabaseHoisted = vi.hoisted(() => (tables: Record<string, unknown[]>) => {
  // Inlined because vi.mock factories are hoisted above imports.
  const calls: { table: string; method: string; args: unknown[] }[] = []
  const from = (table: string) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'upsert', 'delete', 'eq', 'in', 'order', 'limit', 'single', 'maybeSingle']) b[m] = (...args: unknown[]) => (calls.push({ table, method: m, args }), b)
    b.then = (resolve: (v: unknown) => void) => resolve({ data: tables[table] ?? [], error: null })
    return b
  }
  const channel: Record<string, unknown> = {}
  channel.on = () => channel
  channel.subscribe = () => channel
  return { client: { from, channel: () => channel, removeChannel: () => undefined }, calls }
})

const fake = vi.hoisted(() => makeFakeSupabaseHoisted({
  lists: [
    { id: 'shop', name: 'Shopping', kind: 'shopping', sort: 0 },
    { id: 'todo', name: 'To-do', kind: 'todo', sort: 1 },
  ],
  list_items: [
    { id: 'i1', list_id: 'shop', text: 'Milk', done: false, done_at: null, assignee_id: null, created_at: '2026-12-19T10:00:00Z' },
    { id: 'i2', list_id: 'shop', text: 'Bread', done: true, done_at: '2026-12-19T11:00:00Z', assignee_id: null, created_at: '2026-12-19T10:01:00Z' },
    { id: 'i3', list_id: 'todo', text: 'Book MOT', done: false, done_at: null, assignee_id: null, created_at: '2026-12-19T10:02:00Z' },
  ],
}))
vi.mock('../../lib/supabase', () => ({ supabase: fake.client, friendlyError: String }))

const household = { id: 'h1', name: 'Dear family', timezone: 'Europe/London' }
const me = { id: 'm1', household_id: 'h1', user_id: 'u1', display_name: 'George', colour: '#2563eb', role: 'adult' as const }

describe('ListsPage', () => {
  it('shows the shopping list with done items separately', async () => {
    render(<Providers household={{ household, me, members: [me] }}><ListsPage /></Providers>)
    expect(await screen.findByText('Milk')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Done (1)' })).toBeInTheDocument()
    expect(screen.queryByText('Book MOT')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: /To-do/ }))
    expect(screen.getByText('Book MOT')).toBeInTheDocument()
  })

  it('adds an item to the selected list and ticks items', async () => {
    render(<Providers household={{ household, me, members: [me] }}><ListsPage /></Providers>)
    await screen.findByText('Milk')
    fireEvent.change(screen.getByLabelText('Add to Shopping'), { target: { value: '  Eggs ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(fake.calls).toContainEqual({ table: 'list_items', method: 'insert', args: [{ household_id: 'h1', list_id: 'shop', text: 'Eggs' }] }))

    fireEvent.click(screen.getByRole('checkbox', { name: 'Tick Milk' }))
    await waitFor(() => expect(fake.calls.some((c) => c.table === 'list_items' && c.method === 'update' && (c.args[0] as { done: boolean }).done === true)).toBe(true))
  })
})

describe('ListsPage custom lists', () => {
  it('creates a new to-do list', async () => {
    render(<Providers household={{ household, me, members: [me] }}><ListsPage /></Providers>)
    await screen.findByText('Milk')
    fireEvent.click(screen.getByRole('button', { name: '+ New list' }))
    fireEvent.change(screen.getByLabelText('List name'), { target: { value: 'Holiday packing ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create list' }))
    await waitFor(() => expect(fake.calls).toContainEqual({ table: 'lists', method: 'insert', args: [{ household_id: 'h1', name: 'Holiday packing', kind: 'todo', sort: 2 }] }))
  })

  it('protects the only shopping list from deletion', async () => {
    render(<Providers household={{ household, me, members: [me] }}><ListsPage /></Providers>)
    await screen.findByText('Milk')
    fireEvent.click(screen.getByRole('button', { name: 'Edit this list' }))
    expect(screen.getByText(/only shopping list/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete list' })).not.toBeInTheDocument()
  })

  it('deletes another list after confirmation', async () => {
    render(<Providers household={{ household, me, members: [me] }}><ListsPage /></Providers>)
    await screen.findByText('Milk')
    fireEvent.click(screen.getByRole('tab', { name: /To-do/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit this list' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete list' }))
    fireEvent.click(screen.getByRole('button', { name: /Tap to delete it and its 1 item/ }))
    await waitFor(() => expect(fake.calls.some((c) => c.table === 'lists' && c.method === 'delete')).toBe(true))
  })
})

describe('ListsPage quick delete', () => {
  it('deletes an item with its × button and can undo', async () => {
    render(<Providers household={{ household, me, members: [me] }}><ListsPage /></Providers>)
    await screen.findByText('Milk')
    fireEvent.click(screen.getByRole('button', { name: 'Delete Milk' }))
    await waitFor(() => expect(screen.queryByText('Milk')).not.toBeInTheDocument())
    expect(fake.calls.some((c) => c.table === 'list_items' && c.method === 'delete')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Milk')).toBeInTheDocument()
    expect(fake.calls.some((c) => c.table === 'list_items' && c.method === 'insert' && (c.args[0] as { text: string }).text === 'Milk')).toBe(true)
  })

  it('deletes an item with a left swipe', async () => {
    render(<Providers household={{ household, me, members: [me] }}><ListsPage /></Providers>)
    await screen.findByText('Milk')
    const row = screen.getByTestId('row-Milk').lastElementChild as HTMLElement
    fireEvent.pointerDown(row, { clientX: 300, clientY: 10, pointerType: 'touch' })
    fireEvent.pointerMove(row, { clientX: 250, clientY: 12, pointerType: 'touch' })
    fireEvent.pointerMove(row, { clientX: 150, clientY: 12, pointerType: 'touch' })
    fireEvent.pointerUp(row, { clientX: 150, clientY: 12, pointerType: 'touch' })
    await waitFor(() => expect(screen.queryByText('Milk')).not.toBeInTheDocument())
  })
})
