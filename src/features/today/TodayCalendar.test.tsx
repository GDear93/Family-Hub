import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TodayCalendar } from './TodayCalendar'

const setWidth = (wide: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: wide && q.includes('min-width'), media: q, addEventListener: () => {}, removeEventListener: () => {} }))

const show = () =>
  render(
    <MemoryRouter>
      <TodayCalendar events={[]} members={[]} today="2026-12-30" tz="Europe/London" />
    </MemoryRouter>,
  )

describe('TodayCalendar', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows four days on an iPad', () => {
    setWidth(true)
    show()
    expect(screen.getByRole('heading', { name: 'Next four days' })).toBeInTheDocument()
    for (const day of ['Wed', 'Thu', 'Fri', 'Sat']) expect(screen.getByText(day)).toBeInTheDocument()
    expect(screen.queryByText('Sun')).not.toBeInTheDocument()
  })

  it('shows two days on a phone', () => {
    setWidth(false)
    show()
    expect(screen.getByRole('heading', { name: 'Today and tomorrow' })).toBeInTheDocument()
    expect(screen.getByText('Thu')).toBeInTheDocument()
    expect(screen.queryByText('Fri')).not.toBeInTheDocument()
  })
})
