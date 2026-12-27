import { describe, expect, it } from 'vitest'
import { HIGHLIGHT_MS, highlightOutcome } from './highlight'

describe('highlightOutcome', () => {
  it('không có id → none; chưa có dữ liệu → waiting', () => {
    expect(highlightOutcome(null, [])).toBe('none')
    expect(highlightOutcome('a', null)).toBe('waiting')
  })
  it('có dòng → found; không có → missing', () => {
    expect(highlightOutcome('a', [{ logId: 'a' }])).toBe('found')
    expect(highlightOutcome('a', [{ logId: 'b' }])).toBe('missing')
  })
  it('thời gian tô sáng theo Figma (AFTER_DELAY 4 giây)', () => {
    expect(HIGHLIGHT_MS).toBe(4000)
  })
})
