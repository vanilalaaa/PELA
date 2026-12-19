import { describe, expect, it } from 'vitest'
import { WRITING_IMPORT_ACCEPT, WRITING_IMPORT_EXTENSIONS } from './importFileTypes'
import { validateWritingFile } from './validateWritingFile'

const MAX = 5 * 1024 * 1024

describe('validateWritingFile', () => {
  it('chỉ nhận đúng các đuôi trong hằng số duy nhất, không phân biệt hoa thường và khoảng trắng', () => {
    for (const ext of WRITING_IMPORT_EXTENSIONS) {
      expect(validateWritingFile({ name: `de${ext}`, size: 10 }, MAX)).toBeNull()
      expect(validateWritingFile({ name: ` DE${ext.toUpperCase()} `, size: 10 }, MAX)).toBeNull()
    }
    expect(WRITING_IMPORT_ACCEPT).toBe('.docx,.txt,.pdf')
  })
  it.each(['de.doc', 'de.csv', 'de', 'de.txt.exe', 'docx'])('đuôi không hỗ trợ: %s', (name) => {
    expect(validateWritingFile({ name, size: 10 }, MAX)).toEqual({ kind: 'unsupported' })
  })
  it('tệp rỗng', () => {
    expect(validateWritingFile({ name: 'de.txt', size: 0 }, MAX)).toEqual({ kind: 'empty' })
  })
  it('biên dung lượng: đúng bằng giới hạn thì qua, hơn 1 byte thì từ chối', () => {
    expect(validateWritingFile({ name: 'de.pdf', size: MAX }, MAX)).toBeNull()
    expect(validateWritingFile({ name: 'de.pdf', size: MAX + 1 }, MAX)).toEqual({ kind: 'tooLarge', maxMb: 5 })
  })
  it('chưa biết giới hạn (API-30 chưa có): không kiểm dung lượng', () => {
    expect(validateWritingFile({ name: 'de.pdf', size: 999_999_999 }, null)).toBeNull()
  })
})
