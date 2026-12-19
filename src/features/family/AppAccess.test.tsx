import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppAccess } from './AppAccess'

const fake = vi.hoisted(() => {
  const state = { admin: true, invites: [{ email: 'friend@example.test', created_at: '2026-12-19T15:00:00Z', signed_up: false }] }
  const rpc = vi.fn(async (name: string) => {
    if (name === 'is_app_admin') return { data: state.admin, error: null }
    if (name === 'list_signup_invites') return { data: state.invites, error: null }
    return { data: null, error: null }
  })
  return { state, rpc }
})
vi.mock('../../lib/supabase', () => ({ supabase: { rpc: fake.rpc }, friendlyError: String }))

describe('AppAccess', () => {
  beforeEach(() => fake.rpc.mockClear())

  it('is hidden from people who are not the owner', async () => {
    fake.state.admin = false
    const { container } = render(<AppAccess />)
    await waitFor(() => expect(fake.rpc).toHaveBeenCalledWith('is_app_admin'))
    expect(container).toBeEmptyDOMElement()
    fake.state.admin = true
  })

  it('lets the owner allow and remove emails', async () => {
    render(<AppAccess />)
    expect(await screen.findByText('friend@example.test')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Email to allow'), { target: { value: ' mate@example.test ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }))
    await waitFor(() => expect(fake.rpc).toHaveBeenCalledWith('invite_signup', { p_email: 'mate@example.test' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tap to remove' }))
    await waitFor(() => expect(fake.rpc).toHaveBeenCalledWith('revoke_signup_invite', { p_email: 'friend@example.test' }))
  })
})
