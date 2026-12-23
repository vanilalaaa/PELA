import { describe, expect, it } from 'vitest'
import { uploadContentType } from './fileUploader'

describe('uploadContentType', () => {
  it('giữ loại trình duyệt báo', () => {
    expect(uploadContentType('de.pdf', 'application/pdf')).toBe('application/pdf')
    expect(uploadContentType('de.txt', 'text/plain')).toBe('text/plain')
  })
  it('trình duyệt không biết (rỗng, octet-stream): suy từ đuôi, không phân biệt hoa thường', () => {
    expect(uploadContentType('De.DOCX', '')).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
    expect(uploadContentType('de.pdf', 'application/octet-stream')).toBe('application/pdf')
    expect(uploadContentType('de.txt ', '')).toBe('text/plain')
  })
  it('đuôi không hỗ trợ và trình duyệt không biết: null', () => {
    expect(uploadContentType('de.doc', '')).toBeNull()
    expect(uploadContentType('de', 'application/octet-stream')).toBeNull()
  })
})
