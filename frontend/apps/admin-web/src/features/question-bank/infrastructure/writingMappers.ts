import type { SavedWritingItem, WritingItemDraft, WritingItemInput, WritingJob, WritingListItem } from '../application/writingTypes'
import { splitWritingWarnings } from '../application/writingWarnings'
import type { AdminWritingPromptDto, CreateWritingPromptBodyDto, ImportJobSummaryDto, QuestionBankItemDetailDto, QuestionBankRowDto, UpdateQuestionBankItemBodyDto, WritingImportJobDto, WritingItemDto } from './writingDtos'

export function toItemDraft(dto: WritingItemDto): WritingItemDraft {
  return {
    text: dto.text ?? '',
    scoringNote: dto.scoringNote ?? '',
    noteSource: dto.noteSource === 'file' ? 'file' : 'ai',
    // Thiếu khoảng số từ (openapi cho null): 0 để luật đề báo lỗi dưới ô, Admin điền trước khi lưu.
    minWords: dto.minWords ?? 0,
    maxWords: dto.maxWords ?? 0,
    topic: dto.topic ?? '',
    cefrLevel: dto.cefrLevel ?? '',
    questionType: dto.questionType ?? '',
    duplicates: (dto.duplicates ?? []).map((d) => ({ itemId: d.itemId, similarity: d.similarity })),
    edited: dto.edited === true,
  }
}

/** Thẻ gửi lên khi sửa bản xem trước; `duplicates` và `edited` do server tính nên không gửi. */
export function fromItemDraft(draft: WritingItemDraft): WritingItemDto {
  return {
    text: draft.text,
    scoringNote: draft.scoringNote,
    noteSource: draft.noteSource,
    minWords: draft.minWords,
    maxWords: draft.maxWords,
    topic: draft.topic,
    cefrLevel: draft.cefrLevel as WritingItemDto['cefrLevel'],
    questionType: draft.questionType as WritingItemDto['questionType'],
  }
}

export function toWritingJob(dto: WritingImportJobDto): WritingJob {
  const { issues, warnings } = splitWritingWarnings(dto.warnings ?? [])
  return {
    jobId: dto.jobId,
    status: dto.status,
    attempts: dto.attempts,
    error: dto.error ?? null,
    createdAt: dto.createdAt ?? '',
    finishedAt: dto.finishedAt ?? null,
    fileName: dto.fileName ?? '',
    items: (dto.items ?? []).map(toItemDraft),
    itemCount: (dto.items ?? []).length,
    issues,
    warnings,
    savedItemIds: dto.savedItemIds ?? [],
  }
}

/** Dòng của `GET /admin/imports` (không có nội dung thẻ): đủ cho dải "Bản nhập đang chạy". */
export function summaryToWritingJob(dto: ImportJobSummaryDto): WritingJob {
  return {
    jobId: dto.jobId,
    status: dto.status,
    attempts: dto.attempts,
    error: dto.error ?? null,
    createdAt: dto.createdAt,
    finishedAt: dto.finishedAt ?? null,
    fileName: dto.fileName ?? '',
    items: [],
    itemCount: dto.itemCount,
    issues: [],
    warnings: [],
    savedItemIds: [],
  }
}

/** Dòng danh sách Question Bank (skill = writing): `title` là nội dung đề, `taskType` là loại bài. */
export const toListItem = (dto: QuestionBankRowDto): WritingListItem => ({
  itemId: dto.itemId,
  text: dto.title,
  topic: dto.topic,
  cefrLevel: dto.cefrLevel,
  questionType: dto.taskType ?? '',
  minWords: dto.minWords ?? null,
  maxWords: dto.maxWords ?? null,
  status: dto.status,
  createdAt: dto.createdAt,
})

const fromPrompt = (itemId: string, w: AdminWritingPromptDto): SavedWritingItem => ({
  itemId,
  text: w.text,
  topic: w.topic,
  cefrLevel: w.cefrLevel,
  questionType: w.taskType,
  minWords: w.minWords ?? null,
  maxWords: w.maxWords ?? null,
  status: w.status,
  createdAt: w.createdAt,
  scoringNote: w.rubricHint ?? '',
  retiredAt: w.retiredAt ?? null,
})

/** `QuestionBankItemDetail` của một đề Writing; mục không phải Writing là lỗi (đường dẫn sai loại). */
export function toSavedItem(dto: QuestionBankItemDetailDto): SavedWritingItem {
  if (!dto.writing) throw new Error(`Question bank item ${dto.itemId} is not a Writing prompt`)
  return fromPrompt(dto.itemId, dto.writing)
}

export const toCreateBody = (input: WritingItemInput): CreateWritingPromptBodyDto => ({
  text: input.text,
  rubricHint: input.scoringNote,
  minWords: input.minWords,
  maxWords: input.maxWords,
  topic: input.topic,
  cefrLevel: input.cefrLevel as CreateWritingPromptBodyDto['cefrLevel'],
  taskType: input.questionType as CreateWritingPromptBodyDto['taskType'],
})

export const toUpdateBody = (input: Pick<WritingItemInput, 'text' | 'scoringNote' | 'minWords' | 'maxWords'>): UpdateQuestionBankItemBodyDto => ({
  text: input.text,
  rubricHint: input.scoringNote,
  minWords: input.minWords,
  maxWords: input.maxWords,
})
