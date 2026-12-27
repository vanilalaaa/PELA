import { describe, expect, it } from 'vitest'
import { nearestIndex, niceMax, tickIndexes } from './chart-scale'

describe('niceMax', () => {
  it('làm tròn lên bội 1, 2, 5 × 10^n; ≤ 0 thì 1', () => {
    expect(niceMax(7)).toBe(10)
    expect(niceMax(18)).toBe(20)
    expect(niceMax(42)).toBe(50)
    expect(niceMax(1)).toBe(1)
    expect(niceMax(0)).toBe(1)
  })
})

describe('tickIndexes', () => {
  it('đủ nhãn khi ít điểm; nhiều điểm thì cách đều, luôn có đầu và cuối', () => {
    expect(tickIndexes(7, 7)).toEqual([0, 1, 2, 3, 4, 5, 6])
    const t = tickIndexes(30, 7)
    expect(t).toHaveLength(7)
    expect(t[0]).toBe(0)
    expect(t[6]).toBe(29)
    expect(tickIndexes(0, 7)).toEqual([])
  })
})

describe('nearestIndex', () => {
  it('điểm gần nhất theo hoành độ, kẹp trong khoảng', () => {
    expect(nearestIndex(0, 600, 7)).toBe(0)
    expect(nearestIndex(600, 600, 7)).toBe(6)
    expect(nearestIndex(310, 600, 7)).toBe(3)
    expect(nearestIndex(-20, 600, 7)).toBe(0)
    expect(nearestIndex(900, 600, 7)).toBe(6)
  })
})
