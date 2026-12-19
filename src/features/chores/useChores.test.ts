import { describe, expect, it } from 'vitest'
import type { Chore } from '../../lib/types'
import { choresDueOn, groupByMember } from './useChores'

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
