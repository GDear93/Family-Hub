import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SignInPage } from './SignInPage'

const signInWithOtp = vi.fn()
const verifyOtp = vi.fn()
vi.mock('../../lib/supabase', () => ({
  supabase: { auth: { signInWithOtp: (...a: unknown[]) => signInWithOtp(...a), verifyOtp: (...a: unknown[]) => verifyOtp(...a) } },
  friendlyError: (e: { message: string }) => e.message,
}))

describe('SignInPage', () => {
  beforeEach(() => {
    signInWithOtp.mockReset().mockResolvedValue({ error: null })
    verifyOtp.mockReset().mockResolvedValue({ error: null })
  })

  it('emails a code, then verifies it', async () => {
    render(<SignInPage />)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: ' george@example.test ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Email me a code' }))
    await screen.findByRole('heading', { name: 'Check your email' })
    expect(signInWithOtp).toHaveBeenCalledWith({ email: 'george@example.test', options: { shouldCreateUser: true } })

    fireEvent.change(screen.getByLabelText('Code'), { target: { value: '123 456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(verifyOtp).toHaveBeenCalledWith({ email: 'george@example.test', token: '123456', type: 'email' }))
  })

  it('shows an error when the code is wrong', async () => {
    verifyOtp.mockResolvedValue({ error: { message: 'Token has expired or is invalid' } })
    render(<SignInPage />)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'george@example.test' } })
    fireEvent.click(screen.getByRole('button', { name: 'Email me a code' }))
    await screen.findByLabelText('Code')
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: '000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Token has expired or is invalid')
  })
})
