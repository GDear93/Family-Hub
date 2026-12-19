import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CalendarEvent } from '../../lib/types'
import { EventForm } from './EventForm'

const fake = vi.hoisted(() => {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  const from = (table: string) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'single']) b[m] = (...args: unknown[]) => (calls.push({ table, method: m, args }), b)
    b.then = (resolve: (v: unknown) => void) => resolve({ data: table === 'events' ? { id: 'e1' } : null, error: null })
    return b
  }
  return { client: { from }, calls }
})
vi.mock('../../lib/supabase', () => ({ supabase: fake.client, friendlyError: String }))

const members = [{ id: 'arthur', household_id: 'h1', user_id: null, display_name: 'Arthur', colour: '#16a34a', role: 'child' as const }]
const props = { householdId: 'h1', members, tz: 'Europe/London', defaultDate: '2027-07-05' }
const inserted = () => fake.calls.find((c) => c.table === 'events' && c.method === 'insert')?.args[0] as Record<string, unknown>

describe('EventForm', () => {
  beforeEach(() => fake.calls.splice(0))

  it('saves a weekly summer event at the right UTC time', async () => {
    const onDone = vi.fn()
    render(<EventForm {...props} onDone={onDone} />)
    fireEvent.change(screen.getByLabelText('What'), { target: { value: 'Swimming' } })
    fireEvent.change(screen.getByLabelText('Starts'), { target: { value: '09:30' } })
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '10:15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Arthur' }))
    fireEvent.change(screen.getByLabelText('Repeat'), { target: { value: 'weekly' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add event' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(inserted()).toMatchObject({ household_id: 'h1', title: 'Swimming', all_day: false, starts_at: '2027-07-05T08:30:00.000Z', ends_at: '2027-07-05T09:15:00.000Z', rrule: 'FREQ=WEEKLY;BYDAY=MO' })
    expect(fake.calls).toContainEqual({ table: 'event_members', method: 'insert', args: [[{ household_id: 'h1', event_id: 'e1', member_id: 'arthur' }]] })
  })

  it('saves a multi-day all-day event with an exclusive end at local midnight', async () => {
    const onDone = vi.fn()
    render(<EventForm {...props} onDone={onDone} />)
    fireEvent.change(screen.getByLabelText('What'), { target: { value: 'Cornwall' } })
    fireEvent.click(screen.getByLabelText('All day'))
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2027-07-09' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add event' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(inserted()).toMatchObject({ all_day: true, starts_at: '2027-07-04T23:00:00.000Z', ends_at: '2027-07-09T23:00:00.000Z', rrule: null })
  })

  it('treats an end time before the start as finishing the next day', async () => {
    const onDone = vi.fn()
    render(<EventForm {...props} defaultDate="2026-12-31" onDone={onDone} />)
    fireEvent.change(screen.getByLabelText('What'), { target: { value: 'New Year party' } })
    fireEvent.change(screen.getByLabelText('Starts'), { target: { value: '20:00' } })
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '01:00' } })
    expect(screen.getByText('Ends the next day')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add event' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(inserted()).toMatchObject({ starts_at: '2026-12-31T20:00:00.000Z', ends_at: '2027-01-01T01:00:00.000Z' })
  })

  it('deletes just one occurrence of a repeating event', async () => {
    const onDone = vi.fn()
    const event: CalendarEvent = { id: 'e9', title: 'Swimming', notes: null, location: null, all_day: false, starts_at: '2026-12-21T09:00:00Z', ends_at: '2026-12-21T10:00:00Z', rrule: 'FREQ=WEEKLY;BYDAY=MO', exdates: [], member_ids: [] }
    render(<EventForm {...props} event={event} occurrenceDate="2026-12-28" onDone={onDone} />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete this one' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tap to delete this one' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(fake.calls).toContainEqual({ table: 'events', method: 'update', args: [{ exdates: ['2026-12-28'] }] })
    expect(fake.calls.some((c) => c.table === 'events' && c.method === 'delete')).toBe(false)
  })
})
