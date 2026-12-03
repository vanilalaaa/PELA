import type { WritingField } from '@pela/domain'
import type { SavedWritingItem, WritingIssue, WritingItemDraft, WritingItemInput, WritingJob, WritingListItem } from '../application/writingTypes'
import type { WritingImportJobDto, WritingItemDto, WritingItemInputDto, WritingListItemDto, WritingSavedItemDto } from './pendingContracts'

const FIELDS: readonly WritingField[] = ['text', 'scoringNote', 'minWords', 'maxWords', 'wordRange', 'topic', 'cefrLevel', 'questionType']

export function toItemDraft(dto: WritingItemDto): WritingItemDraft {
  return {
    text: dto.text ?? '',
    scoringNote: dto.scoringNote ?? '',
    noteSource: dto.noteSource === 'file' ? 'file' : 'ai',
    minWords: dto.minWords,
    maxWords: dto.maxWords,
    topic: dto.topic ?? '',
    cefrLevel: dto.cefrLevel ?? '',
    questionType: dto.questionType ?? '',
    duplicates: (dto.duplicates ?? []).map((d) => ({ itemId: d.itemId, similarity: d.similarity })),
    edited: dto.edited === true,
  }
}

export function fromItemDraft(draft: WritingItemDraft): WritingItemDto {
  return {
    text: draft.text,
    scoringNote: draft.scoringNote,
    noteSource: draft.noteSource,
    minWords: draft.minWords,
    maxWords: draft.maxWords,
    topic: draft.topic,
    cefrLevel: draft.cefrLevel,
    questionType: draft.questionType,
    duplicates: draft.duplicates.map((d) => ({ ...d })),
  }
}

/** Lỗi theo thẻ của server; lỗi cả file (itemIndex null) đi qua `error` của job nên bỏ ở đây. Trường lạ thành `text`. */
export function toIssues(warnings: WritingImportJobDto['warnings'] | undefined): WritingIssue[] {
  return (warnings ?? []).flatMap((w) => {
    if (w.itemIndex === null || typeof w.itemIndex !== 'number') return []
    const field = (FIELDS as readonly string[]).includes(w.field) ? (w.field as WritingField) : 'text'
    return [{ itemIndex: w.itemIndex, field, code: w.code, message: w.message }]
  })
}

export function toWritingJob(dto: WritingImportJobDto): WritingJob {
  return {
    jobId: dto.jobId,
    status: dto.status,
    attempts: dto.attempts,
    error: dto.error,
    createdAt: dto.createdAt,
    finishedAt: dto.finishedAt,
    fileName: dto.fileName ?? '',
    items: (dto.items ?? []).map(toItemDraft),
    issues: toIssues(dto.warnings),
    savedItemIds: dto.savedItemIds ?? [],
  }
}

export const toListItem = (dto: WritingListItemDto): WritingListItem => ({
  itemId: dto.itemId,
  text: dto.text,
  topic: dto.topic,
  cefrLevel: dto.cefrLevel,
  questionType: dto.questionType,
  minWords: dto.minWords,
  maxWords: dto.maxWords,
  status: dto.status,
  createdAt: dto.createdAt,
})

export const toSavedItem = (dto: WritingSavedItemDto): SavedWritingItem => ({ ...toListItem(dto), scoringNote: dto.scoringNote ?? '', retiredAt: dto.retiredAt ?? null })

export const fromItemInput = (input: WritingItemInput): WritingItemInputDto => ({ ...input })
