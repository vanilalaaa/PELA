import { describe, expect, it } from 'vitest'
import { validateImportFile } from './validateImportFile'

describe('validateImportFile', () => {
  it('hợp lệ: .csv (không phân biệt hoa thường), trong giới hạn', () => {
    expect(validateImportFile({ name: 'a.csv', size: 10 })).toBeNull()
    expect(validateImportFile({ name: 'A.CSV', size: 2 * 1024 * 1024 })).toBeNull()
  })
  it('sai đuôi, rỗng, quá dung lượng (giới hạn lấy từ cấu hình nếu có)', () => {
    expect(validateImportFile({ name: 'a.xlsx', size: 10 })).toEqual({ kind: 'notCsv' })
    expect(validateImportFile({ name: 'csv', size: 10 })).toEqual({ kind: 'notCsv' })
    expect(validateImportFile({ name: 'a.csv', size: 0 })).toEqual({ kind: 'empty' })
    expect(validateImportFile({ name: 'a.csv', size: 2 * 1024 * 1024 + 1 })).toEqual({ kind: 'tooLarge', maxMb: 2 })
    expect(validateImportFile({ name: 'a.csv', size: 600_000 }, 500_000)).toEqual({ kind: 'tooLarge', maxMb: 0.5 })
  })
})
