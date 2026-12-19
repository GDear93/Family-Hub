import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SignInPage } from './SignInPage'

const auth = {
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
}
vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: (...a: unknown[]) => auth.signInWithPassword(...a),
      signUp: (...a: unknown[]) => auth.signUp(...a),
      resetPasswordForEmail: (...a: unknown[]) => auth.resetPasswordForEmail(...a),
    },
  },
  friendlyError: (e: { message: string }) => e.message,
}))

function fill(email: string, password?: string) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } })
  if (password !== undefined) fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
}

describe('SignInPage', () => {
  beforeEach(() => {
    auth.signInWithPassword.mockReset().mockResolvedValue({ error: null })
    auth.signUp.mockReset().mockResolvedValue({ data: { session: {} }, error: null })
    auth.resetPasswordForEmail.mockReset().mockResolvedValue({ error: null })
  })

  it('signs in with a trimmed email and password', async () => {
    render(<SignInPage />)
    fill(' george@example.test ', 'secret-pass')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'george@example.test', password: 'secret-pass' }))
  })

  it('shows the error when sign-in fails', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { message: 'Wrong email or password.' } })
    render(<SignInPage />)
    fill('george@example.test', 'nope')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password.')
  })

  it('creates an account only with a long enough password', async () => {
    render(<SignInPage />)
    fireEvent.click(screen.getByRole('button', { name: 'New here? Create an account' }))
    fill('george@example.test', 'short')
    expect(screen.getByRole('button', { name: 'Create account' })).toBeDisabled()
    fill('george@example.test', 'long-enough')
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(auth.signUp).toHaveBeenCalledWith({ email: 'george@example.test', password: 'long-enough' }))
  })

  it('explains when Supabase still requires email confirmation', async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null })
    render(<SignInPage />)
    fireEvent.click(screen.getByRole('button', { name: 'New here? Create an account' }))
    fill('george@example.test', 'long-enough')
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Check your email')
  })

  it('sends a reset link back to the app', async () => {
    render(<SignInPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password' }))
    fill('george@example.test')
    fireEvent.click(screen.getByRole('button', { name: 'Email me a reset link' }))
    await waitFor(() => expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('george@example.test', { redirectTo: `${window.location.origin}/` }))
    expect(await screen.findByRole('status')).toHaveTextContent('reset link')
  })
})
