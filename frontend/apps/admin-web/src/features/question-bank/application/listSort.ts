import type { operations } from '@pela/api-contract'
import { sortFields, type QuerySortField } from '@/core/application/sortContract'
import type { CatalogCapabilities } from './ports'
import type { WritingCapabilities } from './writingPorts'

type QuestionBankQuery = NonNullable<operations['listQuestionBank']['parameters']['query']>
/** Trường của enum `sort` của `GET /admin/question-bank` (openapi, API-77). */
export type QuestionBankSortField = QuerySortField<QuestionBankQuery>
/** Tập con của enum: tên trường không có trong enum là lỗi biên dịch. */
type Fields<K extends QuestionBankSortField> = K

/**
 * Mọi trường của enum `sort` (một enum chung cho hai kỹ năng). `Record` buộc khai đủ: openapi thêm hoặc bớt trường thì báo lỗi
 * biên dịch tới khi sửa ở đây.
 */
export const QUESTION_BANK_SORT_FIELDS = sortFields<QuestionBankSortField>({
  title: true,
  taskType: true,
  topic: true,
  cefrLevel: true,
  minWords: true,
  questionCount: true,
  durationSec: true,
  orderIndex: true,
  createdAt: true,
})

/** Trường sắp xếp của Writing (openapi: trường của kỹ năng kia → 422). */
export const WRITING_SORT_FIELDS = sortFields<Fields<'title' | 'taskType' | 'topic' | 'cefrLevel' | 'minWords' | 'createdAt'>>({
  title: true,
  taskType: true,
  topic: true,
  cefrLevel: true,
  minWords: true,
  createdAt: true,
})

/** Trường sắp xếp theo cột của danh sách bài nghe; `orderIndex` chỉ dùng khi đổi thứ tự (`LISTENING_ORDER_FIELD`). */
export const LISTENING_SORT_FIELDS = sortFields<Fields<'title' | 'topic' | 'cefrLevel' | 'questionCount' | 'durationSec' | 'createdAt'>>({
  title: true,
  topic: true,
  cefrLevel: true,
  questionCount: true,
  durationSec: true,
  createdAt: true,
})

/** Thứ tự do Admin đặt (DE-5), dùng khi danh sách ở chế độ đổi thứ tự. */
export const LISTENING_ORDER_FIELD: Fields<'orderIndex'> = 'orderIndex'

/** Mọi trường bài nghe server nhận, kể cả thứ tự đổi bằng kéo thả. */
export const LISTENING_REQUEST_SORT_FIELDS = [...LISTENING_SORT_FIELDS, LISTENING_ORDER_FIELD] as const

/** Trường sắp xếp được dùng cho danh sách Writing; catalog không khai `listFilters` thì không sắp xếp. */
export const writingSortFields = (c: WritingCapabilities): readonly string[] => (c.listFilters ? WRITING_SORT_FIELDS : [])

/** Trường sắp xếp theo cột cho danh sách bài nghe; catalog không khai `listExtras` thì không sắp xếp. */
export const listeningSortFields = (c: CatalogCapabilities): readonly string[] => (c.listExtras ? LISTENING_SORT_FIELDS : [])
