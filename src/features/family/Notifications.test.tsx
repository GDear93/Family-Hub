import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DeviceNotifications, NotificationSettings } from './Notifications'

const fake = vi.hoisted(() => {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  const rows: Record<string, unknown> = {
    notification_settings: { member_id: 'm1', morning_time: '07:30:00', evening_time: null, event_reminders: true },
  }
  const from = (table: string) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'maybeSingle']) b[m] = (...args: unknown[]) => (calls.push({ table, method: m, args }), b)
    b.then = (resolve: (v: unknown) => void) => resolve({ data: rows[table] ?? null, error: null })
    return b
  }
  return { client: { from }, calls }
})
vi.mock('../../lib/supabase', () => ({ supabase: fake.client, friendlyError: String }))

describe('NotificationSettings', () => {
  it('shows the morning summary time and turns on the evening reminder', async () => {
    render(<NotificationSettings memberId="m1" reloadKey={0} />)
    expect(await screen.findByLabelText('Morning summary time')).toHaveValue('07:30')
    fireEvent.click(screen.getByLabelText('Evening reminder of chores not done'))
    expect(screen.getByLabelText('Evening reminder time')).toHaveValue('19:00')
    await waitFor(() => expect(fake.calls.some((c) => c.method === 'update' && (c.args[0] as { evening_time?: string }).evening_time === '19:00')).toBe(true))
  })

  it('changes the morning time', async () => {
    render(<NotificationSettings memberId="m1" reloadKey={0} />)
    fireEvent.change(await screen.findByLabelText('Morning summary time'), { target: { value: '06:45' } })
    await waitFor(() => expect(fake.calls.some((c) => c.method === 'update' && (c.args[0] as { morning_time?: string }).morning_time === '06:45')).toBe(true))
  })
})

describe('DeviceNotifications', () => {
  it('explains Add to Home Screen on an iPhone browser tab', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari')
    render(<DeviceNotifications householdId="h1" onChanged={() => undefined} />)
    expect(await screen.findByText(/Add to Home Screen/)).toBeInTheDocument()
  })
})
