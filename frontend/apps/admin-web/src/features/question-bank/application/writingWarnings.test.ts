import { describe, expect, it } from 'vitest'
import { fileWarnings, hasInFileDuplicate, splitWritingWarnings } from './writingWarnings'

describe('splitWritingWarnings', () => {
  it('tách lỗi theo luật (chặn lưu) khỏi cảnh báo trùng trong tệp và cảnh báo cả tệp (không chặn)', () => {
    const { issues, warnings } = splitWritingWarnings([
      { itemIndex: 0, field: 'wordRange', code: 'WORD_RANGE_INVERTED', message: 'x' },
      { itemIndex: 2, field: 'text', code: 'DUPLICATE_IN_FILE', message: 'Similar to prompt #1' },
      { itemIndex: null, field: 'text', code: 'DUPLICATE_CHECK_UNAVAILABLE' },
      { itemIndex: null, field: 'text', code: 'TOO_MANY_PROMPTS' },
      { itemIndex: null, field: 'text', code: 'PROMPT_TEXT_EMPTY' },
      { itemIndex: 1, field: 'la', code: 'TOPIC_UNKNOWN' },
      { itemIndex: null, field: null, code: 'SOMETHING_ELSE' },
    ])
    expect(issues).toEqual([
      { itemIndex: 0, field: 'wordRange', code: 'WORD_RANGE_INVERTED', message: 'x' },
      { itemIndex: 1, field: 'text', code: 'TOPIC_UNKNOWN', message: undefined },
    ])
    expect(fileWarnings(warnings)).toEqual(['DUPLICATE_CHECK_UNAVAILABLE', 'TOO_MANY_PROMPTS', 'PROMPT_TEXT_EMPTY'])
    expect(hasInFileDuplicate(warnings, 2)).toBe(true)
    expect(hasInFileDuplicate(warnings, 0)).toBe(false)
  })

  it('bỏ cảnh báo lặp lại (hai cặp trùng cùng một thẻ chỉ cần một dòng)', () => {
    const { warnings } = splitWritingWarnings([
      { itemIndex: 1, code: 'DUPLICATE_IN_FILE' },
      { itemIndex: 1, code: 'DUPLICATE_IN_FILE' },
    ])
    expect(warnings).toEqual([{ itemIndex: 1, code: 'DUPLICATE_IN_FILE' }])
  })
})
