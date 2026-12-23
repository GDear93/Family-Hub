import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TodayChores } from './TodayChores'

const setChoreDone = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('./useChores', async (orig) => ({ ...(await orig<typeof import('./useChores')>()), setChoreDone }))

const members = [{ id: 'dad', household_id: 'h1', user_id: 'u1', display_name: 'George', colour: '#2563eb', role: 'adult' as const }]
const chores = [
  { id: 'bins', title: 'Bins out', rrule: 'FREQ=WEEKLY;BYDAY=MO', start_date: '2026-12-01', assignee_ids: ['dad'] },
  { id: 'dishes', title: 'Dishes', rrule: 'FREQ=DAILY', start_date: '2026-12-01', assignee_ids: ['dad'] },
]

describe('TodayChores', () => {
  it('shows a missed chore as overdue and ticks it off for the day it was due', async () => {
    const onChanged = vi.fn(async () => {})
    const view = (completions: { id: string; chore_id: string; due_date: string; completed_by: string }[]) => <TodayChores householdId="h1" members={members} me={members[0]} chores={chores} completions={completions} today="2026-12-23" onChanged={onChanged} />
    const { rerender } = render(view([]))
    expect(screen.getByText('Overdue · since Mon')).toBeInTheDocument()
    expect(screen.getByText('0 of 2 done')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Tick Bins out for George'))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(setChoreDone).toHaveBeenCalledWith('h1', chores[0], '2026-12-21', true, 'dad')
    // After the refresh it's no longer overdue, but stays on screen ticked until reload.
    rerender(view([{ id: 'x', chore_id: 'bins', due_date: '2026-12-21', completed_by: 'dad' }]))
    expect(screen.getByLabelText('Untick Bins out for George')).toBeInTheDocument()
    expect(screen.queryByText('Overdue · since Mon')).not.toBeInTheDocument()
    expect(screen.getByText('1 of 2 done')).toBeInTheDocument()
  })

  it('stays hidden once ticked off for the missed date', () => {
    render(<TodayChores householdId="h1" members={members} me={members[0]} chores={chores} completions={[{ id: 'x', chore_id: 'bins', due_date: '2026-12-21', completed_by: 'dad' }]} today="2026-12-23" onChanged={async () => {}} />)
    expect(screen.queryByText('Bins out')).not.toBeInTheDocument()
  })
})
