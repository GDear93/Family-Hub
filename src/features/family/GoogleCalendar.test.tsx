import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { GoogleCalendar } from './GoogleCalendar'

const fake = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { rpc: fake.rpc, functions: { invoke: fake.invoke } } }))

describe('GoogleCalendar', () => {
  beforeEach(() => {
    fake.rpc.mockReset()
    fake.invoke.mockReset()
  })

  it('shows an error passed back from Google sign-in', async () => {
    fake.rpc.mockResolvedValue({ data: [], error: null })
    window.history.pushState(null, '', '/family?google_error=Something%20failed')
    render(<GoogleCalendar householdId="h1" isAdult />)
    expect(await screen.findByText('Something failed')).toBeInTheDocument()
    expect(window.location.search).toBe('')
  })

  it('offers adults the connect button', async () => {
    fake.rpc.mockResolvedValue({ data: [], error: null })
    render(<GoogleCalendar householdId="h1" isAdult />)
    expect(await screen.findByRole('button', { name: 'Connect Google Calendar' })).toBeInTheDocument()
  })

  it('tells children an adult connects it', async () => {
    fake.rpc.mockResolvedValue({ data: [], error: null })
    render(<GoogleCalendar householdId="h1" isAdult={false} />)
    expect(await screen.findByText(/An adult in the family can connect it/)).toBeInTheDocument()
  })

  it('lets an adult pick the calendar, preferring one called Family', async () => {
    fake.rpc.mockResolvedValue({ data: [{ status: 'choose_calendar', calendar_name: null, google_email: 'fam@example.com', last_synced_at: null, last_error: null }], error: null })
    fake.invoke.mockImplementation(async (_fn: string, { body }: { body: { action: string } }) =>
      body.action === 'calendars' ? { data: { calendars: [{ id: 'me', name: 'Me', primary: true }, { id: 'fam', name: 'Family', primary: false }] }, error: null } : { data: { ok: true }, error: null },
    )
    render(<GoogleCalendar householdId="h1" isAdult />)
    const family = await screen.findByRole('radio', { name: /Family/ })
    expect(family).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Use this calendar' }))
    await waitFor(() => expect(fake.invoke).toHaveBeenCalledWith('google-calendar', { body: { action: 'choose', householdId: 'h1', calendarId: 'fam' } }))
  })

  it('shows what it syncs with and asks before disconnecting', async () => {
    fake.rpc.mockResolvedValueOnce({ data: [{ status: 'connected', calendar_name: 'Family', google_email: 'fam@example.com', last_synced_at: new Date().toISOString(), last_error: null }], error: null })
    render(<GoogleCalendar householdId="h1" isAdult />)
    expect(await screen.findByText('Family')).toBeInTheDocument()
    expect(screen.getByText(/just now/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    expect(screen.getByRole('button', { name: 'Tap to disconnect' })).toBeInTheDocument()
    expect(fake.rpc).toHaveBeenCalledTimes(1)
  })

  it('asks to reconnect when Google access was removed', async () => {
    fake.rpc.mockResolvedValue({ data: [{ status: 'needs_reconnect', calendar_name: 'Family', google_email: null, last_synced_at: null, last_error: 'x' }], error: null })
    render(<GoogleCalendar householdId="h1" isAdult />)
    expect(await screen.findByRole('button', { name: 'Reconnect Google' })).toBeInTheDocument()
  })
})
