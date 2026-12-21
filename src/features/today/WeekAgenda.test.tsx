import { render, screen, within, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { CalendarEvent, Member } from '../../lib/types'
import { WeekAgenda } from './WeekAgenda'

const members = [{ id: 'm1', household_id: 'h1', user_id: 'u1', display_name: 'George', colour: '#2563eb', role: 'adult' }] as Member[]
const ev = (id: string, title: string, starts_at: string, ends_at: string, all_day = false): CalendarEvent => ({ id, title, notes: null, location: null, all_day, starts_at, ends_at, rrule: null, exdates: [], member_ids: ['m1'] })

describe('WeekAgenda', () => {
  const events = [
    ev('a', 'Swimming', '2026-12-21T17:00:00Z', '2026-12-21T18:00:00Z'),
    ev('b', 'Christmas Day', '2026-12-25T00:00:00Z', '2026-12-26T00:00:00Z', true),
    ev('c', 'Next week thing', '2026-12-29T10:00:00Z', '2026-12-29T11:00:00Z'),
  ]

  it('shows Monday to Sunday of this week with events on their days', () => {
    render(<MemoryRouter><WeekAgenda events={events} members={members} today="2026-12-23" tz="Europe/London" /></MemoryRouter>)
    const days = screen.getByTestId('week-grid').children
    expect(days[0]).toHaveTextContent('Mon 21')
    expect(within(days[0] as HTMLElement).getByText('Swimming')).toBeInTheDocument()
    expect(days[4]).toHaveTextContent('Christmas Day')
    expect(days[6]).toHaveTextContent('Sun 27')
    expect(screen.getByTestId('week-grid')).not.toHaveTextContent('Next week thing')
  })

  it('steps to next week', () => {
    render(<MemoryRouter><WeekAgenda events={events} members={members} today="2026-12-23" tz="Europe/London" /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }))
    expect(screen.getByTestId('week-grid')).toHaveTextContent('Next week thing')
    expect(screen.getByText('Next week')).toBeInTheDocument()
  })
})
