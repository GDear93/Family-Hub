import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TodayPage } from './TodayPage'

const me = { id: 'm1', household_id: 'h1', user_id: 'u1', display_name: 'George', colour: '#2563eb', role: 'adult' }
const sam = { ...me, id: 'm2', user_id: 'u2', display_name: 'Sam', colour: '#db2777' }
const empty = { data: { events: [], chores: [], completions: [], plan: [], recipes: [] }, error: null, refresh: vi.fn(), setData: vi.fn() }

vi.mock('../../household/context', () => ({ useHousehold: () => ({ me, members: [me, sam], household: { id: 'h1', name: 'Home', timezone: 'Europe/London' } }) }))
vi.mock('../calendar/useEvents', () => ({ useEvents: () => ({ ...empty, data: [] }) }))
vi.mock('../chores/TodayChores', () => ({ TodayChores: () => null }))
vi.mock('../chores/useChores', () => ({ useChores: () => empty }))
vi.mock('../meals/useMeals', () => ({ useTodayMeals: () => ({ ...empty, data: [] }) }))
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
  beforeEach(() => localStorage.clear())

  it('has the calendar down the left, then chores and one list', () => {
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    const tiles = screen.getByTestId('today-tiles').children
    expect([...tiles].map((t) => t.getAttribute('aria-label'))).toEqual(['Calendar', 'Chores', 'Shopping'])
    expect(tiles[0].className).toContain('md:row-span-2')
    expect(screen.getByTestId('today-grid')).toBeInTheDocument()
  })

  it('switches the list tile to another list, without done items, and remembers it', () => {
    const { unmount } = render(<MemoryRouter><TodayPage /></MemoryRouter>)
    expect(screen.getByRole('region', { name: 'Shopping' })).toHaveTextContent('Milk')
    fireEvent.change(screen.getByLabelText('Choose which list to show'), { target: { value: 'l2' } })
    const tile = screen.getByRole('region', { name: 'House jobs' })
    expect(tile).toHaveTextContent('Fix the gate')
    expect(tile).toHaveTextContent('Sam')
    expect(tile).not.toHaveTextContent('Done already')
    expect(screen.getByRole('link', { name: 'Open House jobs' })).toHaveAttribute('href', '/lists?list=l2')
    unmount()
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    expect(screen.getByRole('region', { name: 'House jobs' })).toBeInTheDocument()
  })

  it('ticks off list items in place', async () => {
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    fireEvent.click(screen.getByLabelText('Tick Milk'))
    expect(await screen.findByLabelText('Untick Milk')).toBeInTheDocument()
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ done: true }))
  })

  const tileNames = () => [...screen.getByTestId('today-tiles').children].map((t) => t.getAttribute('aria-label'))

  it('changes the layout and remembers it', () => {
    const { unmount } = render(<MemoryRouter><TodayPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Layout' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Four equal' }))
    expect(tileNames()).toEqual(['Calendar', 'Chores', 'Shopping', 'Meals'])
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    unmount()
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    expect(tileNames()).toEqual(['Calendar', 'Chores', 'Shopping', 'Meals'])
  })

  it('swaps tiles, can show two lists, and keeps left-out tiles underneath', () => {
    render(<MemoryRouter initialEntries={['/?layout']}><TodayPage /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Tile 1'), { target: { value: 'chores' } })
    expect(tileNames()).toEqual(['Chores', 'Calendar', 'Shopping'])
    fireEvent.change(screen.getByLabelText('Tile 2'), { target: { value: 'list2' } })
    expect(tileNames()).toEqual(['Chores', 'House jobs', 'Shopping'])
    expect(screen.getByRole('region', { name: 'Calendar' })).toBeInTheDocument()
    // Choosing the other tile's list swaps them rather than showing it twice.
    fireEvent.change(screen.getByLabelText('Choose which list to show'), { target: { value: 'l2' } })
    expect(tileNames()).toEqual(['Chores', 'Shopping', 'House jobs'])
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(tileNames()).toEqual(['Calendar', 'Chores', 'House jobs'])
  })
})
