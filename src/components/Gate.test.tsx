import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Providers } from '../test/fakes'
import { Gate } from './Gate'

vi.mock('../lib/supabase', () => ({ supabase: {}, friendlyError: String }))

const app = <p>the app</p>
const household = { id: 'h1', name: 'Dear family', timezone: 'Europe/London' }
const me = { id: 'm1', household_id: 'h1', user_id: 'user-1', display_name: 'George', colour: '#2563eb', role: 'adult' as const }

describe('Gate', () => {
  it('shows the app in preview mode when Supabase is not configured', () => {
    render(<Providers auth={{ configured: false, session: null }}><Gate>{app}</Gate></Providers>)
    expect(screen.getByText('the app')).toBeInTheDocument()
  })

  it('asks a signed-out user to sign in', () => {
    render(<Providers auth={{ session: null }}><Gate>{app}</Gate></Providers>)
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText('the app')).not.toBeInTheDocument()
  })

  it('asks for a new password after a reset link', () => {
    render(<Providers auth={{ recovering: true }} household={{ household, me, members: [me] }}><Gate>{app}</Gate></Providers>)
    expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument()
    expect(screen.queryByText('the app')).not.toBeInTheDocument()
  })

  it('sends a signed-in user without a household to onboarding', () => {
    render(<Providers><Gate>{app}</Gate></Providers>)
    expect(screen.getByRole('heading', { name: 'Welcome to Family Hub' })).toBeInTheDocument()
  })

  it('shows the app once the user has a household', () => {
    render(<Providers household={{ household, me, members: [me] }}><Gate>{app}</Gate></Providers>)
    expect(screen.getByText('the app')).toBeInTheDocument()
  })
})
