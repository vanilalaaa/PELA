import { describe, expect, it } from 'vitest'
import { formatDuration } from './duration'

describe('formatDuration', () => {
  it.each([
    [0, '0:00'],
    [9, '0:09'],
    [72, '1:12'],
    [600, '10:00'],
    [59.6, '1:00'],
  ])('%s → %s', (input, expected) => expect(formatDuration(input)).toBe(expected))
  it('null, âm, NaN → rỗng', () => {
    expect(formatDuration(null)).toBe('')
    expect(formatDuration(-1)).toBe('')
    expect(formatDuration(Number.NaN)).toBe('')
  })
})
