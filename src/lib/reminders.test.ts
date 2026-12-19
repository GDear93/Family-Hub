import { describe, expect, it } from 'vitest'
import { planNotifications, type PlanInput, type ReminderEvent } from '../../supabase/functions/_shared/reminders.ts'

const george = { id: 'g', display_name: 'George' }
const partner = { id: 'p', display_name: 'Sam' }
const arthur = { id: 'a', display_name: 'Arthur' }

const ev = (over: Partial<ReminderEvent>): ReminderEvent => ({
  id: 'e1', title: 'Swimming', all_day: false, starts_at: '2026-12-21T17:00:00Z', ends_at: '2026-12-21T18:00:00Z', rrule: null, exdates: [], location: null, reminder_minutes: null, member_ids: [], ...over,
})

function input(over: Partial<PlanInput>): PlanInput {
  return {
    now: new Date('2026-12-21T07:30:00Z'),
    tz: 'Europe/London',
    members: [george, partner, arthur],
    settings: [
      { member_id: 'g', morning_time: '07:30', evening_time: '19:00', event_reminders: true },
      { member_id: 'p', morning_time: null, evening_time: null, event_reminders: true },
    ],
    subscribedMemberIds: ['g', 'p'],
    events: [],
    chores: [],
    completedChoreIds: [],
    dinners: [],
    ...over,
  }
}

describe('morning summary', () => {
  it('sends at the chosen time with events, my chores and tea', () => {
    const notices = planNotifications(input({
      events: [ev({}), ev({ id: 'e2', title: 'Bin day', all_day: true, starts_at: '2026-12-21T00:00:00Z', ends_at: '2026-12-22T00:00:00Z' })],
      chores: [
        { id: 'c1', title: 'Hoover', rrule: 'FREQ=DAILY', start_date: '2026-12-01', assignee_ids: ['g'] },
        { id: 'c2', title: 'Ironing', rrule: 'FREQ=DAILY', start_date: '2026-12-01', assignee_ids: ['p'] },
        { id: 'c3', title: 'Bins out', rrule: 'FREQ=DAILY', start_date: '2026-12-01', assignee_ids: [] },
      ],
      dinners: ['Chicken katsu'],
    }))
    expect(notices).toEqual([{ key: 'morning:g:2026-12-21', memberId: 'g', title: 'Good morning, George', body: 'All day Bin day\n17:00–18:00 Swimming\nChores: Hoover, Bins out\nTea: Chicken katsu', url: '/' }])
  })

  it('still sends shortly after (a missed run), but not 10+ minutes late or early', () => {
    expect(planNotifications(input({ now: new Date('2026-12-21T07:38:00Z') }))).toHaveLength(1)
    expect(planNotifications(input({ now: new Date('2026-12-21T07:41:00Z') }))).toHaveLength(0)
    expect(planNotifications(input({ now: new Date('2026-12-21T07:29:00Z') }))).toHaveLength(0)
  })

  it('follows UK time after the clocks go forward', () => {
    const n = planNotifications(input({ now: new Date('2027-03-29T06:30:00Z') }))
    expect(n.map((x) => x.key)).toEqual(['morning:g:2027-03-29'])
    expect(planNotifications(input({ now: new Date('2027-03-29T07:30:00Z') }))).toHaveLength(0)
  })

  it('says so when nothing is planned', () => {
    expect(planNotifications(input({}))[0].body).toBe('Nothing planned today.')
  })

  it('needs a device: no notices for people without notifications on', () => {
    expect(planNotifications(input({ subscribedMemberIds: ['p'] }))).toEqual([])
  })
})

describe('evening chore reminder', () => {
  const chores = [
    { id: 'c1', title: 'Hoover', rrule: 'FREQ=DAILY', start_date: '2026-12-01', assignee_ids: ['g'] },
    { id: 'c2', title: 'Water plants', rrule: 'FREQ=WEEKLY;BYDAY=MO', start_date: '2026-12-01', assignee_ids: [] },
  ]
  it('lists chores still not done', () => {
    const n = planNotifications(input({ now: new Date('2026-12-21T19:00:00Z'), chores, completedChoreIds: ['c1'] }))
    expect(n).toEqual([{ key: 'evening:g:2026-12-21', memberId: 'g', title: '1 chore still to do', body: 'Water plants', url: '/chores' }])
  })
  it('stays quiet when everything is done', () => {
    expect(planNotifications(input({ now: new Date('2026-12-21T19:00:00Z'), chores, completedChoreIds: ['c1', 'c2'] }))).toEqual([])
  })
})

describe('event reminders', () => {
  it('reminds the people on the event, minutes before', () => {
    const n = planNotifications(input({ now: new Date('2026-12-21T16:45:00Z'), events: [ev({ reminder_minutes: 15, member_ids: ['g', 'a'], location: 'Leisure centre' })] }))
    expect(n).toEqual([{ key: 'event:e1:2026-12-21:15:g', memberId: 'g', title: 'Swimming', body: 'In 15 minutes · 17:00 · Leisure centre', url: '/calendar' }])
  })

  it('reminds everyone with a device when nobody is on the event, unless they turned event reminders off', () => {
    const settings = [
      { member_id: 'g', morning_time: null, evening_time: null, event_reminders: true },
      { member_id: 'p', morning_time: null, evening_time: null, event_reminders: false },
    ]
    const n = planNotifications(input({ now: new Date('2026-12-21T16:00:00Z'), settings, events: [ev({ reminder_minutes: 60 })] }))
    expect(n.map((x) => [x.memberId, x.body])).toEqual([['g', 'In 1 hour · 17:00']])
  })

  it('handles repeating events and clock changes', () => {
    // Weekly at 17:00 UK time, set up in winter; the March occurrence is 16:00 UTC.
    const weekly = ev({ rrule: 'FREQ=WEEKLY;BYDAY=MO', reminder_minutes: 30, member_ids: ['g'] })
    expect(planNotifications(input({ now: new Date('2027-03-29T15:30:00Z'), settings: [{ member_id: 'g', morning_time: null, evening_time: null, event_reminders: true }], events: [weekly] })).map((x) => x.key)).toEqual(['event:e1:2027-03-29:30:g'])
  })

  it('reminds about all-day events at 08:00, or 18:00 the day before', () => {
    const allDay = (m: number) => ev({ all_day: true, title: 'Cornwall', starts_at: '2026-12-22T00:00:00Z', ends_at: '2026-12-23T00:00:00Z', reminder_minutes: m, member_ids: ['g'] })
    const s = [{ member_id: 'g', morning_time: null, evening_time: null, event_reminders: true }]
    expect(planNotifications(input({ now: new Date('2026-12-21T18:00:00Z'), settings: s, events: [allDay(1440)] }))[0].body).toBe('Tomorrow (all day)')
    expect(planNotifications(input({ now: new Date('2026-12-22T08:00:00Z'), settings: s, events: [allDay(0)] }))[0].body).toBe('Today (all day)')
  })

  it('says "Tomorrow at" for day-before reminders on timed events', () => {
    const n = planNotifications(input({ now: new Date('2026-12-20T17:00:00Z'), settings: [{ member_id: 'g', morning_time: null, evening_time: null, event_reminders: true }], events: [ev({ reminder_minutes: 1440, member_ids: ['g'] })] }))
    expect(n[0].body).toBe('Tomorrow at 17:00')
  })
})
