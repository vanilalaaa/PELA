import { describe, expect, it } from 'vitest'
import { clampPage, displayRange, lastPageOf, pageItems } from './pagination'

describe('displayRange', () => {
  it('trang đầu, giữa, cuối (126 dòng, cỡ 20)', () => {
    expect(displayRange(1, 20, 126)).toEqual({ from: 1, to: 20 })
    expect(displayRange(3, 20, 126)).toEqual({ from: 41, to: 60 })
    expect(displayRange(7, 20, 126)).toEqual({ from: 121, to: 126 })
  })
  it('không có dữ liệu → 0–0', () => expect(displayRange(1, 20, 0)).toEqual({ from: 0, to: 0 }))
  it('tổng và trang cuối khớp nhau (ADMIN-FLOW-19)', () => {
    for (const total of [1, 19, 20, 21, 126, 303]) {
      const last = lastPageOf(total, 20)
      expect(displayRange(last, 20, total).to).toBe(total)
    }
  })
})

describe('pageItems', () => {
  it('≤ 7 trang: hiện đủ', () => expect(pageItems(3, 5)).toEqual([1, 2, 3, 4, 5]))
  it('đầu: 1 2 3 4 5 … 13', () => expect(pageItems(2, 13)).toEqual([1, 2, 3, 4, 5, 'gap-end', 13]))
  it('giữa: 1 … 5 6 7 … 13', () => expect(pageItems(6, 13)).toEqual([1, 'gap-start', 5, 6, 7, 'gap-end', 13]))
  it('cuối: 1 … 9 10 11 12 13', () => expect(pageItems(12, 13)).toEqual([1, 'gap-start', 9, 10, 11, 12, 13]))
  it('luôn tối đa 7 ô và gồm trang hiện tại, đầu, cuối', () => {
    for (let last = 1; last <= 30; last++)
      for (let p = 1; p <= last; p++) {
        const items = pageItems(p, last)
        expect(items.length).toBeLessThanOrEqual(7)
        expect(items).toContain(p)
        expect(items).toContain(1)
        expect(items).toContain(last)
      }
  })
})

describe('clampPage', () => {
  it('vượt tổng → trang cuối; nhỏ hơn 1 → 1; total 0 → 1', () => {
    expect(clampPage(9, 126, 20)).toBe(7)
    expect(clampPage(0, 126, 20)).toBe(1)
    expect(clampPage(5, 0, 20)).toBe(1)
  })
})
