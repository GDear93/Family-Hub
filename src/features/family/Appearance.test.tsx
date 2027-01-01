import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { Appearance } from './Appearance'

describe('Appearance', () => {
  afterEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.theme
  })

  it('switches theme and remembers it on this device', () => {
    render(<MemoryRouter><Appearance /></MemoryRouter>)
    expect(screen.getByRole('radio', { name: /Warm & homely/ })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: /Bold & colourful/ }))
    expect(document.documentElement.dataset.theme).toBe('bold')
    expect(localStorage.getItem('fh-theme')).toBe('bold')
    expect(screen.getByRole('radio', { name: /Bold & colourful/ })).toHaveAttribute('aria-checked', 'true')
  })

  it('stores the dark mode choice', () => {
    render(<MemoryRouter><Appearance /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Dark mode'), { target: { value: 'dark' } })
    expect(localStorage.getItem('fh-night')).toBe('dark')
  })
})
