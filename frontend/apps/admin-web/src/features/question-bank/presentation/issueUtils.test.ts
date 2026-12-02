import i18next from 'i18next'
import { describe, expect, it } from 'vitest'
import { issueMessage } from './issueUtils'

const t = i18next.t.bind(i18next)
const issue = (over: object) => ({ clipIndex: 0, row: 3, column: 'voice', code: 'VOICE_REQUIRED', ...over })

describe('issueMessage: chi tiết phân biệt lỗi cùng loại trong một bài', () => {
  it('lỗi giọng ghi tên người nói', () => {
    expect(issueMessage(issue({ speaker: 'Traveller' }), t)).toBe('Chưa chọn giọng cho người nói Traveller.')
    expect(issueMessage(issue({ code: 'VOICE_UNKNOWN', speaker: 'B' }), t)).toContain('người nói B')
    expect(issueMessage(issue({ code: 'SAME_VOICE', speaker: 'B' }), t)).toContain('Người nói B')
  })
  it('lỗi câu hỏi có tiền tố số câu; lựa chọn trống/trùng ghi chữ cái', () => {
    expect(issueMessage(issue({ code: 'EXPLANATION_REQUIRED', column: 'explanation', question: 2 }), t)).toBe('Câu hỏi 2: Thiếu giải thích đáp án.')
    expect(issueMessage(issue({ code: 'OPTION_EMPTY', column: 'option_a', question: 1, option: 'C' }), t)).toBe('Câu hỏi 1: Lựa chọn C đang trống.')
    expect(issueMessage(issue({ code: 'OPTIONS_NOT_DISTINCT', question: 3, option: 'D' }), t)).toBe('Câu hỏi 3: Lựa chọn D trùng với lựa chọn đứng trước.')
  })
  it('lỗi từ server không có chi tiết: câu chung; mã lạ dùng câu của server', () => {
    expect(issueMessage(issue({}), t)).toBe('Chưa chọn giọng cho người nói.')
    expect(issueMessage(issue({ code: 'SOMETHING_NEW', message: 'Câu từ server' }), t)).toBe('Câu từ server')
    expect(issueMessage(issue({ code: 'SOMETHING_NEW' }), t)).toBe('Nội dung chưa hợp lệ.')
  })
})
