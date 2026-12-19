import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ChoreForm } from './ChoreForm'

const fake = vi.hoisted(() => {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  const results: Record<string, unknown> = { chores: { id: 'c1' }, chore_assignees: null }
  const from = (table: string) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'single']) b[m] = (...args: unknown[]) => (calls.push({ table, method: m, args }), b)
    b.then = (resolve: (v: unknown) => void) => resolve({ data: results[table], error: null })
    return b
  }
  return { client: { from }, calls }
})
vi.mock('../../lib/supabase', () => ({ supabase: fake.client, friendlyError: String }))

const members = [
  { id: 'dad', household_id: 'h1', user_id: 'u1', display_name: 'George', colour: '#2563eb', role: 'adult' as const },
  { id: 'arthur', household_id: 'h1', user_id: null, display_name: 'Arthur', colour: '#16a34a', role: 'child' as const },
]

describe('ChoreForm', () => {
  it('creates a weekly chore for chosen days and assigns it', async () => {
    const onDone = vi.fn()
    render(<ChoreForm householdId="h1" members={members} today="2026-12-19" onDone={onDone} />)
    fireEvent.change(screen.getByLabelText('Chore'), { target: { value: 'Bins out ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Arthur' }))
    fireEvent.click(screen.getByRole('button', { name: 'Certain days' }))
    expect(screen.getByRole('button', { name: 'Add chore' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Thu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mon' }))
    expect(screen.getByText('Mon and Thu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add chore' }))

    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(fake.calls).toContainEqual({ table: 'chores', method: 'insert', args: [{ household_id: 'h1', title: 'Bins out', rrule: 'FREQ=WEEKLY;BYDAY=MO,TH', start_date: '2026-12-19' }] })
    expect(fake.calls).toContainEqual({ table: 'chore_assignees', method: 'insert', args: [[{ household_id: 'h1', chore_id: 'c1', member_id: 'arthur' }]] })
  })
})
