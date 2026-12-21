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
  const week = () => screen.getByTestId('week-grid')

  it('shows Monday to Sunday of this week as a time grid', () => {
    render(<MemoryRouter><WeekAgenda events={events} members={members} today="2026-12-23" tz="Europe/London" /></MemoryRouter>)
    expect(within(week()).getAllByText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/).map((e) => e.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(within(week()).getByText('Swimming')).toBeInTheDocument()
    expect(within(week()).getByText('Christmas Day')).toBeInTheDocument()
    expect(within(week()).getAllByText('17:00').length).toBeGreaterThanOrEqual(2) // hour label and event time
    expect(week()).not.toHaveTextContent('Next week thing')
  })

  it('steps to next week', () => {
    render(<MemoryRouter><WeekAgenda events={events} members={members} today="2026-12-23" tz="Europe/London" /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }))
    expect(week()).toHaveTextContent('Next week thing')
  })
})
