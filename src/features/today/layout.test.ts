import { describe, expect, it } from 'vitest'
import { cleanSettings, DEFAULT_SETTINGS, LAYOUTS, placeTile, TILES } from './layout'

describe('today layout settings', () => {
  it('falls back to the default for missing or damaged settings', () => {
    for (const raw of [null, 'x', 3, [], { layout: 'nope', order: 'x', days: 99 }]) expect(cleanSettings(raw)).toEqual(DEFAULT_SETTINGS)
  })

  it('drops unknown and repeated tiles and adds missing ones at the end', () => {
    const { order } = cleanSettings({ layout: 'quarters', order: ['meals', 'gone', 'meals', 'chores'], days: 4 })
    expect(order.slice(0, 2)).toEqual(['meals', 'chores'])
    expect([...order].sort()).toEqual([...TILES].sort())
  })

  it('swaps when a tile is already somewhere else', () => {
    expect(placeTile(['calendar', 'chores', 'list'], 0, 'list')).toEqual(['list', 'chores', 'calendar'])
  })

  it('never has more slots than tiles', () => {
    for (const l of LAYOUTS) expect(l.slots.length).toBeLessThan(TILES.length)
  })
})
