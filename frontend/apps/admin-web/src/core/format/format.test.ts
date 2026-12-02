import { describe, expect, it } from 'vitest'
import { formatDate, formatDateTime, formatNumber, formatTime } from './index'

describe('formatDate / formatTime (Asia/Ho_Chi_Minh)', () => {
  it('đổi UTC sang giờ Việt Nam (+7), có thể sang ngày kế tiếp', () => {
    expect(formatDate('2026-10-06T17:30:00Z')).toBe('07/10/2026')
    expect(formatTime('2026-10-06T17:30:00Z')).toBe('00:30')
    expect(formatDateTime('2026-10-06T02:45:00Z')).toBe('09:45 06/10/2026')
  })
  it('dùng 24 giờ, đệm số 0', () => {
    expect(formatTime('2026-01-05T16:05:00Z')).toBe('23:05')
    expect(formatDate(new Date('2026-01-05T00:00:00+07:00'))).toBe('05/01/2026')
  })
  it('giá trị rỗng hoặc sai → chuỗi rỗng', () => {
    expect(formatDate(null)).toBe('')
    expect(formatDate(undefined)).toBe('')
    expect(formatDate('')).toBe('')
    expect(formatTime('không phải ngày')).toBe('')
  })
})

describe('formatNumber (vi-VN)', () => {
  it('dấu chấm ngăn nghìn', () => {
    expect(formatNumber(0)).toBe('0')
    expect(formatNumber(999)).toBe('999')
    expect(formatNumber(1250)).toBe('1.250')
    expect(formatNumber(2418)).toBe('2.418')
    expect(formatNumber(1234567)).toBe('1.234.567')
  })
  it('dấu phẩy thập phân', () => {
    expect(formatNumber(4.2, 1)).toBe('4,2')
    expect(formatNumber(1126.5, 1)).toBe('1.126,5')
  })
  it('số âm, NaN, vô cực, rỗng', () => {
    expect(formatNumber(-1250)).toBe('-1.250')
    expect(formatNumber(-0.001, 1)).toBe('0,0')
    expect(formatNumber(NaN)).toBe('')
    expect(formatNumber(Infinity)).toBe('')
    expect(formatNumber(null)).toBe('')
  })
})
