import { describe, expect, it } from 'vitest'
import { addDays, isIsoDate, isPeriod, PERIODS, periodRange, toApiDateRange, todayVn, validateDateRange } from './dateRange'

describe('toApiDateRange', () => {
  it('from 00:00 +07:00; to là 00:00 +07:00 của ngày hôm sau (bao trọn ngày cuối)', () => {
    expect(toApiDateRange('2026-11-01', '2026-11-30')).toEqual({ from: '2026-11-01T00:00:00+07:00', to: '2026-12-01T00:00:00+07:00' })
  })
  it('cuối tháng, cuối năm, năm nhuận', () => {
    expect(toApiDateRange(null, '2026-12-31').to).toBe('2027-01-01T00:00:00+07:00')
    expect(toApiDateRange(null, '2024-02-28').to).toBe('2024-02-29T00:00:00+07:00')
    expect(toApiDateRange(null, '2024-02-29').to).toBe('2024-03-01T00:00:00+07:00')
    expect(toApiDateRange(null, '2026-02-28').to).toBe('2026-03-01T00:00:00+07:00')
    expect(toApiDateRange(null, '2026-01-31').to).toBe('2026-02-01T00:00:00+07:00')
  })
  it('đầu rỗng hoặc sai → null', () => {
    expect(toApiDateRange('', undefined)).toEqual({ from: null, to: null })
    expect(toApiDateRange('2026-13-40', 'abc')).toEqual({ from: null, to: null })
  })
  it('một ngày: from = ngày đó, to = hôm sau', () => {
    expect(toApiDateRange('2026-11-05', '2026-11-05')).toEqual({ from: '2026-11-05T00:00:00+07:00', to: '2026-11-06T00:00:00+07:00' })
  })
})

describe('validateDateRange', () => {
  const now = Date.parse('2026-11-15T10:00:00+07:00')
  it('hợp lệ, một đầu rỗng, cùng ngày', () => {
    expect(validateDateRange('2026-11-01', '2026-11-15', now)).toBeNull()
    expect(validateDateRange('', '2026-11-10', now)).toBeNull()
    expect(validateDateRange(null, null, now)).toBeNull()
  })
  it('từ > đến', () => expect(validateDateRange('2026-11-10', '2026-11-01', now)).toBe('order'))
  it('ngày tương lai theo giờ Việt Nam', () => {
    expect(validateDateRange(null, '2026-11-16', now)).toBe('future')
    // 17:30 UTC ngày 15 đã là 00:30 ngày 16 giờ Việt Nam
    const lateVn = Date.parse('2026-11-15T17:30:00Z')
    expect(todayVn(lateVn)).toBe('2026-11-16')
    expect(validateDateRange(null, '2026-11-16', lateVn)).toBeNull()
  })
  it('sai định dạng', () => expect(validateDateRange('2026-02-30', null, now)).toBe('invalid'))
})

describe('helpers', () => {
  it('isIsoDate', () => {
    expect(isIsoDate('2026-02-28')).toBe(true)
    expect(isIsoDate('2026-02-29')).toBe(false)
    expect(isIsoDate('26-02-28')).toBe(false)
  })
  it('addDays', () => expect(addDays('2026-12-31', 1)).toBe('2027-01-01'))
})

describe('periodRange', () => {
  const now = Date.parse('2026-12-03T05:00:00Z') // 12:00 ngày 03/12/2026 giờ Việt Nam
  it('Ngày = hôm nay; Tuần = 7 ngày; Tháng = 30 ngày; Năm = 365 ngày (gồm cả hôm nay)', () => {
    expect(periodRange('day', now)).toEqual({ from: '2026-12-03', to: '2026-12-03' })
    expect(periodRange('week', now)).toEqual({ from: '2026-11-27', to: '2026-12-03' })
    expect(periodRange('month', now)).toEqual({ from: '2026-11-04', to: '2026-12-03' })
    expect(periodRange('year', now)).toEqual({ from: '2025-12-04', to: '2026-12-03' })
  })
  it('tính theo giờ Việt Nam: 17:30 UTC đã là ngày hôm sau', () => {
    expect(periodRange('day', Date.parse('2026-12-03T17:30:00Z'))).toEqual({ from: '2026-12-04', to: '2026-12-04' })
  })
  it('mọi khoảng kỳ đều hợp lệ (không tương lai, từ ≤ đến)', () => {
    for (const p of PERIODS) {
      const r = periodRange(p, now)
      expect(validateDateRange(r.from, r.to, now)).toBeNull()
    }
  })
  it('isPeriod', () => {
    expect(isPeriod('week')).toBe(true)
    expect(isPeriod('decade')).toBe(false)
    expect(isPeriod(null)).toBe(false)
  })
})
