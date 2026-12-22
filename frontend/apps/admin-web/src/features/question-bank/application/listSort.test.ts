import { describe, expect, it } from 'vitest'
import { LISTENING_PENDING_SORT_FIELDS, listeningSortFields, QUESTION_BANK_SORT_FIELDS, WRITING_PENDING_SORT_FIELDS, writingSortFields } from './listSort'

const listening = { options: true, jobs: true, reorder: false, clipReprocess: false }
const writing = { options: true, jobs: true, manualEntry: true }

describe('listSort', () => {
  it('openapi /admin/question-bank chưa có sort: chế độ API không có trường nào', () => {
    expect(QUESTION_BANK_SORT_FIELDS).toEqual([])
    expect(writingSortFields({ ...writing, listFilters: false })).toEqual([])
    expect(listeningSortFields({ ...listening, listExtras: false })).toEqual([])
  })

  it('server giả (API-77) nhận trường theo tên của dòng openapi, không phải tên domain', () => {
    expect(writingSortFields({ ...writing, listFilters: true })).toBe(WRITING_PENDING_SORT_FIELDS)
    expect(WRITING_PENDING_SORT_FIELDS).toEqual(['title', 'taskType', 'topic', 'cefrLevel', 'minWords', 'createdAt'])
    expect(listeningSortFields({ ...listening, listExtras: true })).toBe(LISTENING_PENDING_SORT_FIELDS)
    expect(LISTENING_PENDING_SORT_FIELDS).not.toContain('orderIndex')
  })
})
