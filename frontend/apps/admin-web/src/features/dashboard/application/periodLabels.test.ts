import { describe, expect, it } from 'vitest'
import { dayMonth, fullDate, periodParts } from './periodLabels'

describe('periodLabels', () => {
  it('tách năm, tháng, ngày và thứ (0 = Chủ nhật)', () => {
    expect(periodParts('2026-12-20')).toEqual({ year: 2026, month: 12, day: 20, weekday: 0 })
    expect(periodParts('2026-09-30').weekday).toBe(3)
  })
  it('dd/mm và dd/mm/yyyy, không lệch ngày vì múi giờ', () => {
    expect(dayMonth('2026-01-05')).toBe('05/01')
    expect(fullDate('2026-01-05')).toBe('05/01/2026')
  })
})
