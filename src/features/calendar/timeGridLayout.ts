import { timeIn, zonedToUtc } from '../../lib/zoned'
import { addDays } from '../../lib/recurrence'
import type { Occurrence } from './expand'

export interface Placed<O extends Occurrence = Occurrence> {
  o: O
  /** Minutes from local midnight, clipped to the day. */
  startMin: number
  endMin: number
  /** Column within its overlapping group, and how many columns the group has. */
  col: number
  cols: number
}

const minutesOf = (d: Date, tz: string) => {
  const [h, m] = timeIn(d, tz).split(':').map(Number)
  return h * 60 + m
}

/** Positions a day's timed occurrences like a calendar app: by time, side by side when they overlap. */
export function layoutDay<O extends Occurrence>(occurrences: O[], day: string, tz: string): Placed<O>[] {
  const dayStart = zonedToUtc(day, '00:00', tz).getTime()
  const dayEnd = zonedToUtc(addDays(day, 1), '00:00', tz).getTime()
  const items = occurrences
    .filter((o) => !o.allDay)
    .map((o) => {
      const s = Math.max(o.start.getTime(), dayStart)
      const e = Math.min(Math.max(o.end.getTime(), o.start.getTime() + 30 * 60_000), dayEnd)
      const startMin = s <= dayStart ? 0 : minutesOf(new Date(s), tz)
      const endMin = e >= dayEnd ? 24 * 60 : Math.max(minutesOf(new Date(e), tz), startMin + 15)
      return { o, startMin, endMin, col: 0, cols: 1 }
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin)

  // Group overlapping events, then give each the first free column in its group.
  let group: typeof items = []
  let groupEnd = -1
  const finish = () => {
    const cols = Math.max(1, ...group.map((g) => g.col + 1))
    for (const g of group) g.cols = cols
    group = []
  }
  for (const it of items) {
    if (it.startMin >= groupEnd) {
      finish()
      groupEnd = -1
    }
    const used = new Set(group.filter((g) => g.endMin > it.startMin).map((g) => g.col))
    let col = 0
    while (used.has(col)) col++
    it.col = col
    group.push(it)
    groupEnd = Math.max(groupEnd, it.endMin)
  }
  finish()
  return items
}

/** Hours to show: 07:00–21:00 by default, stretched to fit earlier or later events. */
export function hourRange(placed: Placed[], defaultFrom = 7, defaultTo = 21): [number, number] {
  let from = defaultFrom
  let to = defaultTo
  for (const p of placed) {
    from = Math.min(from, Math.floor(p.startMin / 60))
    to = Math.max(to, Math.ceil(p.endMin / 60))
  }
  return [Math.max(0, from), Math.min(24, to)]
}
