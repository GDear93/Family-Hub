import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { YourData } from './YourData'

const rpc = vi.hoisted(() => vi.fn())
const tables = vi.hoisted(() => [] as string[])
vi.mock('../../lib/supabase', () => {
  const from = (table: string) => {
    tables.push(table)
    const b = {
      select: () => b,
      eq: () => b,
      order: () => b,
      range: () => b,
      maybeSingle: async () => ({ data: { id: 'h1', name: 'The Dears' }, error: null }),
      then: (resolve: (v: unknown) => void) => resolve({ data: [{ id: `${table}-1` }], error: null }),
    }
    return b
  }
  return { supabase: { rpc, from }, friendlyError: (e: unknown) => (e as { message: string }).message }
})
const saveExport = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('../../lib/exportData', async (orig) => ({ ...(await orig<typeof import('../../lib/exportData')>()), saveExport }))

const household = { id: 'h1', name: 'The Dears', timezone: 'Europe/London' } as never

describe('YourData', () => {
  beforeEach(() => {
    rpc.mockReset()
    tables.length = 0
  })

  it('downloads every household table', async () => {
    render(<YourData household={household} isAdult onHouseholdDeleted={vi.fn()} onAccountDeleted={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Download our data' }))
    await waitFor(() => expect(saveExport).toHaveBeenCalled())
    const [data, filename] = saveExport.mock.calls[0] as unknown as [Record<string, unknown>, string]
    expect(filename).toMatch(/^family-hub-\d{4}-\d{2}-\d{2}\.json$/)
    expect(data.household).toEqual({ id: 'h1', name: 'The Dears' })
    expect(data.events).toEqual([{ id: 'events-1' }])
    expect(tables).not.toContain('push_subscriptions')
    expect(tables).not.toContain('household_invites')
  })

  it('only deletes the household after its name is typed', async () => {
    rpc.mockResolvedValue({ error: null })
    const onHouseholdDeleted = vi.fn(async () => {})
    render(<YourData household={household} isAdult onHouseholdDeleted={onHouseholdDeleted} onAccountDeleted={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete household…' }))
    const go = screen.getByRole('button', { name: 'Delete household for good' })
    expect(go).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Type “The Dears” to confirm'), { target: { value: 'The Dears' } })
    fireEvent.click(go)
    await waitFor(() => expect(onHouseholdDeleted).toHaveBeenCalled())
    expect(rpc).toHaveBeenCalledWith('delete_household', { p_household: 'h1', p_confirm_name: 'The Dears' })
  })

  it('shows why an account cannot be deleted', async () => {
    rpc.mockResolvedValue({ error: { message: "You're the only adult with an account in your household." } })
    const onAccountDeleted = vi.fn()
    render(<YourData household={household} isAdult onHouseholdDeleted={vi.fn()} onAccountDeleted={onAccountDeleted} />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account…' }))
    fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), { target: { value: 'DELETE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account for good' }))
    expect(await screen.findByText(/only adult with an account/)).toBeInTheDocument()
    expect(onAccountDeleted).not.toHaveBeenCalled()
  })

  it('hides household deletion from children', () => {
    render(<YourData household={household} isAdult={false} onHouseholdDeleted={vi.fn()} onAccountDeleted={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Delete household…' })).not.toBeInTheDocument()
  })
})
