import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Providers } from '../../test/fakes'
import { OnboardingPage } from './OnboardingPage'

const rpc = vi.fn()
vi.mock('../../lib/supabase', () => ({
  supabase: { rpc: (...a: unknown[]) => rpc(...a) },
  friendlyError: (e: { message: string }) => e.message,
}))

describe('OnboardingPage', () => {
  beforeEach(() => rpc.mockReset().mockResolvedValue({ data: 'h1', error: null }))

  it('creates a household with trimmed names, then refreshes', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined)
    render(<Providers household={{ refresh }}><OnboardingPage /></Providers>)
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: ' George ' } })
    fireEvent.change(screen.getByLabelText('Household name'), { target: { value: ' The Dear family ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create household' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(rpc).toHaveBeenCalledWith('create_household', { p_name: 'The Dear family', p_display_name: 'George' })
  })

  it('joins with an invite code', async () => {
    render(<Providers><OnboardingPage /></Providers>)
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Partner' } })
    fireEvent.change(screen.getByLabelText('Invite code'), { target: { value: 'abcde 23456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Join household' }))
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('accept_invite', { p_code: 'ABCDE 23456', p_display_name: 'Partner' }))
  })

  it('shows the error for a bad code', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'That code is invalid, used or expired' } })
    render(<Providers><OnboardingPage /></Providers>)
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Partner' } })
    fireEvent.change(screen.getByLabelText('Invite code'), { target: { value: 'ZZZZZ22222' } })
    fireEvent.click(screen.getByRole('button', { name: 'Join household' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('invalid, used or expired')
  })
})
