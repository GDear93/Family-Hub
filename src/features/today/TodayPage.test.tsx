import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { TodayPage } from './TodayPage'

const me = { id: 'm1', household_id: 'h1', user_id: 'u1', display_name: 'George', colour: '#2563eb', role: 'adult' }
const sam = { ...me, id: 'm2', user_id: 'u2', display_name: 'Sam', colour: '#db2777' }
const empty = { data: { events: [], chores: [], completions: [], plan: [], recipes: [] }, error: null, refresh: vi.fn(), setData: vi.fn() }

vi.mock('../../household/context', () => ({ useHousehold: () => ({ me, members: [me, sam], household: { id: 'h1', name: 'Home', timezone: 'Europe/London' } }) }))
vi.mock('../calendar/useEvents', () => ({ useEvents: () => ({ ...empty, data: [] }) }))
vi.mock('../chores/TodayChores', () => ({ TodayChores: () => null }))
vi.mock('../chores/useChores', () => ({ useChores: () => empty }))
vi.mock('../meals/useMeals', () => ({ useMeals: () => empty }))
vi.mock('./WeatherCard', () => ({ WeatherCard: () => null }))
vi.mock('../lists/useLists', () => ({
  useLists: () => ({
    ...empty,
    data: {
      lists: [
        { id: 'l1', name: 'Shopping', kind: 'shopping', sort: 0 },
        { id: 'l2', name: 'House jobs', kind: 'todo', sort: 1 },
        { id: 'l3', name: 'Holiday packing', kind: 'todo', sort: 2 },
      ],
      items: [
        { id: 'i1', list_id: 'l1', text: 'Milk', done: false, assignee_id: null, created_at: '2026-12-20T10:00:00Z' },
        { id: 'i2', list_id: 'l2', text: 'Fix the gate', done: false, assignee_id: 'm2', created_at: '2026-12-20T10:00:00Z' },
        { id: 'i3', list_id: 'l2', text: 'Done already', done: true, assignee_id: null, created_at: '2026-12-20T10:00:00Z' },
      ],
    },
  }),
}))

const update = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({
  supabase: { from: () => ({ update: (v: unknown) => (update(v), { eq: async () => ({ error: null }) }) }) },
  friendlyError: String,
}))

describe('TodayPage tiles', () => {
  it('has the four main tiles in order: calendar, to do, shopping, chores', () => {
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    const tiles = screen.getByTestId('today-tiles').children
    expect([...tiles].map((t) => t.getAttribute('aria-label'))).toEqual(['Calendar', 'To do', 'Shopping', 'Chores'])
    expect(screen.getByTestId('today-grid')).toBeInTheDocument()
  })

  it('shows to-do lists grouped by list, without done items', () => {
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    const todo = screen.getByRole('region', { name: 'To do' })
    expect(todo).toHaveTextContent('House jobs')
    expect(todo).toHaveTextContent('Fix the gate')
    expect(todo).toHaveTextContent('Sam')
    expect(todo).not.toHaveTextContent('Done already')
    expect(todo).not.toHaveTextContent('Holiday packing') // nothing left on it
    expect(screen.getByRole('link', { name: 'House jobs' })).toHaveAttribute('href', '/lists?list=l2')
  })

  it('ticks off shopping and to-do items in place', async () => {
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    fireEvent.click(screen.getByLabelText('Tick Milk'))
    expect(await screen.findByLabelText('Untick Milk')).toBeInTheDocument()
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ done: true }))
    fireEvent.click(screen.getByLabelText('Tick Fix the gate'))
    expect(await screen.findByLabelText('Untick Fix the gate')).toBeInTheDocument()
  })
})
