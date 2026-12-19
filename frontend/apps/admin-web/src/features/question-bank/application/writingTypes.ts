import type { WritingDuplicate, WritingField, WritingIssue, WritingItemDraft, WritingNoteSource, WritingQuestionType } from '@pela/domain'
import type { ImportJobStatus } from './types'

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
  /** Lỗi theo thẻ do server báo (gộp với lỗi client khi hiển thị). */
  issues: WritingIssue[]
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
  minWords: number
  maxWords: number
  status: WritingItemStatus
  createdAt: string
}

/** Đề đã lưu (kèm ghi chú chấm). */
export interface SavedWritingItem extends WritingListItem {
  scoringNote: string
  retiredAt: string | null
}

/** Nội dung gửi khi sửa đề đã lưu hoặc nhập thủ công. Topic và level cũng sửa được (A1 tính lại embedding). */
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
