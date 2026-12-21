import { render, screen } from '@testing-library/react'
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
        { id: 'i1', list_id: 'l1', text: 'Milk', done: false, assignee_id: null },
        { id: 'i2', list_id: 'l2', text: 'Fix the gate', done: false, assignee_id: 'm2' },
        { id: 'i3', list_id: 'l2', text: 'Done already', done: true, assignee_id: null },
      ],
    },
  }),
}))

describe('TodayPage lists', () => {
  it('shows each to-do list next to the shopping list', () => {
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    const jobs = screen.getByRole('region', { name: 'House jobs' })
    expect(jobs).toHaveTextContent('Fix the gate')
    expect(jobs).toHaveTextContent('Sam')
    expect(jobs).not.toHaveTextContent('Done already')
    expect(screen.getByRole('region', { name: 'Holiday packing' })).toHaveTextContent('Nothing to do.')
    expect(screen.getByRole('region', { name: 'Shopping' })).toHaveTextContent('Milk')
    expect(screen.getByRole('link', { name: 'Open House jobs' })).toHaveAttribute('href', '/lists?list=l2')
  })
})

describe('TodayPage layout', () => {
  it('leads with the calendar, then to-do lists, then shopping', () => {
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    const order = [screen.getByRole('region', { name: 'Calendar' }), screen.getByRole('region', { name: 'House jobs' }), screen.getByRole('region', { name: 'Shopping' })]
    for (let i = 1; i < order.length; i++) expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByTestId('week-grid').children).toHaveLength(7)
  })
})
