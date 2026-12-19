import { describe, expect, it } from 'vitest'
import { jobClip } from './testJobs'
import { addLine, addQuestion, anchorId, removeLine, removeQuestion, setLine, setOption, setVoice } from './clipDraft'

const draft = () => jobClip().draft

describe('clipDraft', () => {
  it('anchorId có dòng hoặc không (dòng Admin thêm tay)', () => {
    expect(anchorId(2, 'answer', 7)).toBe('clip-2-answer-7')
    expect(anchorId(0, 'title', null)).toBe('clip-0-title-x')
  })

  it('không đổi bản gốc (bất biến)', () => {
    const d = draft()
    const next = setLine(d, 0, { en: 'Khác' })
    expect(d.lines[0]!.en).toBe('Hello there.')
    expect(next.lines[0]!.en).toBe('Khác')
  })

  it('đổi người nói của dòng cuối cùng loại giọng không còn dùng; thêm dòng kế thừa người nói cuối', () => {
    let d = setLine(draft(), 1, { speaker: 'A' })
    expect(d.voices).toEqual({ A: 'Kore' })
    d = addLine(d)
    expect(d.lines.at(-1)).toMatchObject({ row: null, speaker: 'A', en: '', vi: '' })
    d = setVoice(d, 'A', 'Zephyr')
    expect(d.voices.A).toBe('Zephyr')
  })

  it('xóa dòng thoại: câu căn cứ trỏ theo dòng còn lại, xóa đúng dòng căn cứ thì bỏ', () => {
    const base = addLine(draft())
    const q = base.questions[0]!
    const d = { ...base, questions: [0, 1, 2, null].map((evidenceLine) => ({ ...q, evidenceLine })) }
    expect(removeLine(d, 1).questions.map((x) => x.evidenceLine)).toEqual([0, null, 1, null])
  })

  it('xóa dòng cuối của một người nói bỏ giọng của người đó', () => {
    const d = removeLine(draft(), 1)
    expect(d.lines).toHaveLength(1)
    expect(d.voices).toEqual({ A: 'Kore' })
  })

  it('câu hỏi: sửa lựa chọn, thêm câu rỗng 4 lựa chọn, xóa', () => {
    let d = setOption(draft(), 0, 1, 'Maybe')
    expect(d.questions[0]!.options).toEqual(['Hi', 'Maybe', 'No', 'Yes'])
    d = addQuestion(d)
    expect(d.questions).toHaveLength(2)
    expect(d.questions[1]).toMatchObject({ row: null, type: 'choose_heard', options: ['', '', '', ''], answer: '' })
    expect(removeQuestion(d, 0).questions).toHaveLength(1)
  })
})
