import { describe, expect, it } from 'vitest'
import { filledStars, formatSigned, greetingName, hasReviewerField, isAllZero, pairSeries, percentChange, starDistribution, toLevelBars } from './dashboardStats'

describe('percentChange', () => {
  it('tính phần trăm, làm tròn 1 chữ số', () => {
    expect(percentChange(48, 42)).toBe(14.3)
    expect(percentChange(30, 40)).toBe(-25)
    expect(percentChange(5, 5)).toBe(0)
  })
  it('kỳ trước 0 hoặc thiếu → null', () => {
    expect(percentChange(5, 0)).toBeNull()
    expect(percentChange(5, null)).toBeNull()
    expect(percentChange(5, undefined)).toBeNull()
  })
})

describe('greetingName', () => {
  it('bỏ họ khi có từ 2 từ trở lên', () => {
    expect(greetingName('Nguyễn Thu Hà')).toBe('Thu Hà')
    expect(greetingName('Trần   Thu  Hà ')).toBe('Thu Hà')
    expect(greetingName('Lê Hà')).toBe('Hà')
  })
  it('một từ giữ nguyên; rỗng → ""', () => {
    expect(greetingName('Hà')).toBe('Hà')
    expect(greetingName('  ')).toBe('')
    expect(greetingName(null)).toBe('')
  })
})

describe('toLevelBars', () => {
  it('đủ 6 cấp theo thứ tự, thiếu thì 0, tách unassigned', () => {
    expect(toLevelBars({ B1: 3, A1: 2, unassigned: 4 })).toEqual({
      bars: [
        { level: 'A1', count: 2 },
        { level: 'A2', count: 0 },
        { level: 'B1', count: 3 },
        { level: 'B2', count: 0 },
        { level: 'C1', count: 0 },
        { level: 'C2', count: 0 },
      ],
      unassigned: 4,
    })
  })
})

describe('isAllZero và pairSeries', () => {
  it('toàn 0 hoặc rỗng là rỗng', () => {
    expect(isAllZero([0, 0])).toBe(true)
    expect(isAllZero([])).toBe(true)
    expect(isAllZero([0, 1])).toBe(false)
  })
  it('ghép theo vị trí; không có kỳ trước thì null', () => {
    const cur = [{ period: '2026-12-01', count: 2 }, { period: '2026-12-02', count: 3 }]
    expect(pairSeries(cur, [{ period: '2026-11-24', count: 1 }])).toEqual([
      { period: '2026-12-01', current: 2, previous: 1 },
      { period: '2026-12-02', current: 3, previous: null },
    ])
    expect(pairSeries(cur, null)[0]!.previous).toBeNull()
  })
})

describe('starDistribution và filledStars', () => {
  it('5 → 1 sao, tỉ lệ theo mức cao nhất', () => {
    const d = starDistribution({ 1: 1, 2: 0, 3: 2, 4: 1, 5: 4 })
    expect(d.map((x) => x.stars)).toEqual([5, 4, 3, 2, 1])
    expect(d[0]).toEqual({ stars: 5, count: 4, share: 1 })
    expect(d[2]!.share).toBe(0.5)
  })
  it('không có đánh giá: tỉ lệ 0', () => {
    expect(starDistribution({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }).every((x) => x.share === 0)).toBe(true)
  })
  it('số sao đầy làm tròn, giới hạn 0–5', () => {
    expect(filledStars(4.2)).toBe(4)
    expect(filledStars(4.6)).toBe(5)
    expect(filledStars(null)).toBe(0)
  })
})

describe('formatSigned', () => {
  it('có dấu, dấu phẩy thập phân vi-VN', () => {
    expect(formatSigned(14.3)).toBe('+14,3')
    expect(formatSigned(-25)).toBe('−25')
    expect(formatSigned(0)).toBe('0')
  })
})

describe('hasReviewerField', () => {
  it('có trường reviewer (kể cả null) thì hiện cột; server chưa trả thì ẩn', () => {
    expect(hasReviewerField([{ reviewer: undefined }, { reviewer: null }])).toBe(true)
    expect(hasReviewerField([{ reviewer: undefined }])).toBe(false)
    expect(hasReviewerField([])).toBe(false)
  })
})
