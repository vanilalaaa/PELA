import type { operations } from '@pela/api-contract'
import { sortFields, type QuerySortField } from '@/core/application/sortContract'
import type { CatalogCapabilities } from './ports'
import type { WritingCapabilities } from './writingPorts'

type QuestionBankQuery = NonNullable<operations['listQuestionBank']['parameters']['query']>
type QuestionBankRow = operations['listQuestionBank']['responses'][200]['content']['application/json']['items'][number]
type RowKey<K extends keyof QuestionBankRow> = K

/**
 * Trường sắp xếp `GET /admin/question-bank` theo openapi: chưa có tham số `sort` nên rỗng (chế độ API không sắp xếp, luôn mới nhất
 * trước). Openapi thêm enum (API-77) thì kiểu đổi và `{}` báo lỗi biên dịch tới khi khai đủ trường.
 */
export const QUESTION_BANK_SORT_FIELDS = sortFields<QuerySortField<QuestionBankQuery>>({})

/** PENDING API-77: trường đề xuất cho Writing (tên trường của dòng openapi), chỉ server giả nhận (`listFilters`). */
export const WRITING_PENDING_SORT_FIELDS = sortFields<RowKey<'title' | 'taskType' | 'topic' | 'cefrLevel' | 'minWords' | 'createdAt'>>({
  title: true,
  taskType: true,
  topic: true,
  cefrLevel: true,
  minWords: true,
  createdAt: true,
})

/** PENDING API-77: trường đề xuất cho Listening, gồm `durationSec` (trường mới của API-77); chỉ server giả nhận (`listExtras`). */
export const LISTENING_PENDING_SORT_FIELDS = sortFields<RowKey<'title' | 'topic' | 'cefrLevel' | 'questionCount' | 'createdAt'> | 'durationSec'>({
  title: true,
  topic: true,
  cefrLevel: true,
  questionCount: true,
  durationSec: true,
  createdAt: true,
})

/** Trường sắp xếp được dùng cho danh sách Writing ở chế độ hiện tại. */
export const writingSortFields = (c: WritingCapabilities): readonly string[] => (c.listFilters ? WRITING_PENDING_SORT_FIELDS : QUESTION_BANK_SORT_FIELDS)

/** Trường sắp xếp được dùng cho danh sách bài nghe ở chế độ hiện tại (thứ tự `orderIndex` khi đổi thứ tự đi đường riêng). */
export const listeningSortFields = (c: CatalogCapabilities): readonly string[] => (c.listExtras ? LISTENING_PENDING_SORT_FIELDS : QUESTION_BANK_SORT_FIELDS)
