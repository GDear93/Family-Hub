import { describe, expect, it } from 'vitest'
import { formatInviteCode } from './types'

describe('formatInviteCode', () => {
  it('splits a 10-character code into two groups', () => {
    expect(formatInviteCode('ABCDE23456')).toBe('ABCDE 23456')
  })
  it('leaves other lengths alone', () => {
    expect(formatInviteCode('ABC')).toBe('ABC')
  })
})
