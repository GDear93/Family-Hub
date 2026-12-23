import { describe, expect, it } from 'vitest'
import type { Chore } from '../../lib/types'
import { choresDueOn, groupByMember, missedDates, overdueChores } from './useChores'

const chore = (id: string, assignee_ids: string[], rrule = 'FREQ=DAILY', start_date = '2026-12-01'): Chore => ({ id, title: id, rrule, start_date, assignee_ids })

describe('choresDueOn', () => {
  it('keeps only chores that fall on the date', () => {
    const chores = [chore('daily', []), chore('tuesdays', [], 'FREQ=WEEKLY;BYDAY=TU'), chore('later', [], 'FREQ=DAILY', '2027-01-01')]
    expect(choresDueOn(chores, '2026-12-22').map((c) => c.id)).toEqual(['daily', 'tuesdays'])
    expect(choresDueOn(chores, '2026-12-23').map((c) => c.id)).toEqual(['daily'])
  })
})

describe('groupByMember', () => {
  it('groups in member order, shares chores, and puts unassigned last', () => {
    const chores = [chore('bins', ['dad']), chore('tidy', ['arthur', 'dad']), chore('plants', []), chore('ghost', ['removed'])]
    const groups = groupByMember(chores, ['dad', 'mum', 'arthur'])
    expect(groups.map((g) => [g.memberId, g.chores.map((c) => c.id)])).toEqual([
      ['dad', ['bins', 'tidy']],
      ['arthur', ['tidy']],
      [null, ['plants', 'ghost']],
    ])
  })
})

describe('overdue chores', () => {
  const done = (chore_id: string, due_date: string) => ({ id: `${chore_id}-${due_date}`, chore_id, due_date, completed_by: null })
  const chores = [
    chore('daily', []),
    chore('monday', [], 'FREQ=WEEKLY;BYDAY=MO'),
    chore('sheets', [], 'FREQ=MONTHLY', '2026-12-05'),
    chore('once', [], 'ONCE', '2026-12-10'),
    chore('future', [], 'FREQ=MONTHLY', '2027-01-05'),
  ]

  it('carries a missed chore until it is next due; daily chores never carry', () => {
    // Wed 23 Dec 2026
    expect(missedDates(chores, '2026-12-23').map((m) => [m.chore.id, m.dueDate])).toEqual([
      ['monday', '2026-12-21'],
      ['sheets', '2026-12-05'],
      ['once', '2026-12-10'],
    ])
    // Next Monday: the Monday chore is simply due again, not overdue.
    expect(missedDates(chores, '2026-12-28').map((m) => m.chore.id)).not.toContain('monday')
    // Monthly: on the next 5th it's due again rather than overdue.
    expect(missedDates(chores, '2027-01-05').map((m) => m.chore.id)).not.toContain('sheets')
  })

  it('drops chores ticked off for the missed date', () => {
    const left = overdueChores(chores, [done('sheets', '2026-12-05'), done('monday', '2026-12-14')], '2026-12-23')
    expect(left.map((m) => m.chore.id)).toEqual(['monday', 'once'])
  })
})
