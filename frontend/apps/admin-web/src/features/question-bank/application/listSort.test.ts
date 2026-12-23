import { describe, expect, it } from 'vitest'
import { LISTENING_REQUEST_SORT_FIELDS, LISTENING_SORT_FIELDS, listeningSortFields, QUESTION_BANK_SORT_FIELDS, WRITING_SORT_FIELDS, writingSortFields } from './listSort'

const listening = { options: true, jobs: true, reorder: true, clipReprocess: false }
const writing = { options: true, jobs: true, manualEntry: true }

describe('listSort (enum sort của /admin/question-bank, API-77)', () => {
  it('đủ 9 trường của enum; Writing và Listening là hai tập con, không lẫn trường của nhau', () => {
    expect([...QUESTION_BANK_SORT_FIELDS].sort()).toEqual(['cefrLevel', 'createdAt', 'durationSec', 'minWords', 'orderIndex', 'questionCount', 'taskType', 'title', 'topic'])
    expect(WRITING_SORT_FIELDS).toEqual(['title', 'taskType', 'topic', 'cefrLevel', 'minWords', 'createdAt'])
    expect(LISTENING_SORT_FIELDS).not.toContain('taskType')
    expect(LISTENING_SORT_FIELDS).not.toContain('minWords')
    expect(LISTENING_REQUEST_SORT_FIELDS).toContain('orderIndex')
    for (const f of [...WRITING_SORT_FIELDS, ...LISTENING_REQUEST_SORT_FIELDS]) expect(QUESTION_BANK_SORT_FIELDS).toContain(f)
  })

  it('theo capability: tắt thì không sắp xếp', () => {
    expect(writingSortFields({ ...writing, listFilters: true })).toBe(WRITING_SORT_FIELDS)
    expect(writingSortFields({ ...writing, listFilters: false })).toEqual([])
    expect(listeningSortFields({ ...listening, listExtras: true })).toBe(LISTENING_SORT_FIELDS)
    expect(listeningSortFields({ ...listening, listExtras: false })).toEqual([])
  })
})
