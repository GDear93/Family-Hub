import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ChoreForm } from './ChoreForm'
import { nextMonthDay } from './monthDay'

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

  it('creates a monthly chore starting on the next chosen day', async () => {
    const onDone = vi.fn()
    render(<ChoreForm householdId="h1" members={members} today="2026-12-23" onDone={onDone} />)
    fireEvent.change(screen.getByLabelText('Chore'), { target: { value: 'Change bed sheets' } })
    fireEvent.click(screen.getByRole('button', { name: 'Monthly' }))
    fireEvent.change(screen.getByLabelText('Day of the month'), { target: { value: '5' } })
    expect(screen.getByText('Every month on the 5th')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add chore' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(fake.calls).toContainEqual({ table: 'chores', method: 'insert', args: [{ household_id: 'h1', title: 'Change bed sheets', rrule: 'FREQ=MONTHLY', start_date: '2027-01-05' }] })
  })

  it('offers the last day of the month, every few months', async () => {
    const onDone = vi.fn()
    render(<ChoreForm householdId="h1" members={members} today="2026-12-23" onDone={onDone} />)
    fireEvent.change(screen.getByLabelText('Chore'), { target: { value: 'Pay window cleaner' } })
    fireEvent.click(screen.getByRole('button', { name: 'Monthly' }))
    fireEvent.change(screen.getByLabelText('Day of the month'), { target: { value: 'last' } })
    fireEvent.change(screen.getByLabelText('How many months'), { target: { value: '3' } })
    expect(screen.getByText('Every 3 months on the last day')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add chore' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(fake.calls).toContainEqual({ table: 'chores', method: 'insert', args: [{ household_id: 'h1', title: 'Pay window cleaner', rrule: 'FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=-1', start_date: '2026-12-31' }] })
  })

  it('creates an every-other-week chore on the chosen week', async () => {
    const onDone = vi.fn()
    render(<ChoreForm householdId="h1" members={members} today="2026-12-26" onDone={onDone} />)
    fireEvent.change(screen.getByLabelText('Chore'), { target: { value: 'Recycling bin out' } })
    fireEvent.click(screen.getByRole('button', { name: 'Certain days' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mon' }))
    fireEvent.click(screen.getByRole('button', { name: 'Every other week' }))
    expect(screen.getByRole('group', { name: 'Next one' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mon 4 Jan' }))
    expect(screen.getByText('Every 2 weeks on Mon')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add chore' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(fake.calls).toContainEqual({ table: 'chores', method: 'insert', args: [{ household_id: 'h1', title: 'Recycling bin out', rrule: 'FREQ=WEEKLY;BYDAY=MO;INTERVAL=2', start_date: '2027-01-04' }] })
  })
})

describe('nextMonthDay', () => {
  it('finds the next matching date', () => {
    expect(nextMonthDay('2026-12-23', 23)).toBe('2026-12-23')
    expect(nextMonthDay('2026-12-23', 1)).toBe('2027-01-01')
    expect(nextMonthDay('2027-02-10', 'last')).toBe('2027-02-28')
  })
})
