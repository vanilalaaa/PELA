import type { WritingDuplicate, WritingField, WritingIssue, WritingItemDraft, WritingNoteSource, WritingQuestionType } from '@pela/domain'
import type { ImportJobStatus } from './types'
import type { WritingWarning } from './writingWarnings'

export type { WritingDuplicate, WritingField, WritingIssue, WritingItemDraft, WritingNoteSource, WritingQuestionType }

/** Job nhập đề Writing (`kind = writing_file`): mỗi mục là một thẻ đề. */
export interface WritingJob {
  jobId: string
  status: ImportJobStatus
  attempts: number
  /** Mã lỗi cả file khi `failed` (vd. EXTRACTION_FAILED). */
  error: string | null
  createdAt: string
  finishedAt: string | null
  fileName: string
  items: WritingItemDraft[]
  /** Số thẻ trong bản xem trước; dòng tóm tắt (`GET /admin/imports`) chỉ có số này, không có `items`. */
  itemCount: number
  /** Lỗi theo thẻ do server báo, chặn lưu (gộp với lỗi client khi hiển thị). */
  issues: WritingIssue[]
  /** Cảnh báo không chặn lưu: trùng trong tệp (theo thẻ) và cảnh báo cả tệp (PR #45). */
  warnings: WritingWarning[]
  savedItemIds: string[]
}

export const isWritingJobActive = (job: Pick<WritingJob, 'status'>) => job.status === 'queued' || job.status === 'processing'
export const isWritingJobEditable = (job: Pick<WritingJob, 'status'>) => job.status === 'preview_ready'

export interface WritingSaveResult {
  jobId: string
  itemIds: string[]
}

export type WritingItemStatus = 'active' | 'retired'

/** Một dòng ở danh sách Question Bank (mỗi dòng một đề Writing). */
export interface WritingListItem {
  itemId: string
  text: string
  topic: string
  cefrLevel: string
  questionType: string
  /** null khi đề chưa có khoảng số từ (openapi cho phép). */
  minWords: number | null
  maxWords: number | null
  status: WritingItemStatus
  createdAt: string
}

/** Đề đã lưu (kèm ghi chú chấm). */
export interface SavedWritingItem extends WritingListItem {
  scoringNote: string
  retiredAt: string | null
}

/**
 * Nội dung của một đề khi nhập thủ công. Khi sửa đề đã lưu, server chỉ nhận nội dung, ghi chú chấm và khoảng số từ
 * (`PATCH /admin/question-bank/{itemId}`); topic, level và loại bài chỉ xem.
 */
export interface WritingItemInput {
  text: string
  scoringNote: string
  topic: string
  cefrLevel: string
  questionType: string
  minWords: number
  maxWords: number
}

export interface WritingListQuery {
  q: string
  topic: string | null
  cefrLevel: string | null
  questionType: string | null
  status: WritingItemStatus | null
  sort: { field: string; dir: 'asc' | 'desc' } | null
  page: number
  pageSize: number
}

/** Danh sách chọn và giới hạn cho màn Writing (API-30; chưa có thì giao diện chỉ xem topic). */
export interface WritingOptions {
  topics: string[]
  /** null = chưa biết, client bỏ qua kiểm dung lượng và để server quyết (`FILE_TOO_LARGE`). */
  limits: { maxFileBytes: number | null }
}

/** Kết quả nhập thủ công (`POST /admin/question-bank`): đề đã tạo và các đề có sẵn giống nó (server tính, không chặn lưu). */
export interface WritingCreated {
  item: SavedWritingItem
  duplicates: WritingDuplicate[]
}
