import { describe, expect, it } from 'vitest'
import { normalizeVi } from './normalizeVi'

describe('normalizeVi', () => {
  it.each([
    ['Trần Thu Hà', 'tran thu ha'],
    ['Đặng Đình ĐỨC', 'dang dinh duc'],
    ['  Nguyễn  ', 'nguyen'],
    ['đ Đ', 'd d'],
    ['', ''],
  ])('%s → %s', (input, expected) => expect(normalizeVi(input)).toBe(expected))
  it('chuỗi dạng tổ hợp (NFD) cho cùng kết quả với dạng dựng sẵn', () => {
    expect(normalizeVi('Hà'.normalize('NFD'))).toBe(normalizeVi('Hà'.normalize('NFC')))
  })
  it('null và undefined → rỗng', () => {
    expect(normalizeVi(null)).toBe('')
    expect(normalizeVi(undefined)).toBe('')
  })
})
