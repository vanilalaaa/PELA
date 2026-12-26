import type { Schemas } from '@pela/api-contract'
import type { ImportIssue, ListeningClipDraft, ListeningLineDraft } from '@pela/domain'
import type { AudioState, ClipAudio, ImportJob, JobClip, ListeningListItem, SavedClip } from '../application/types'
import type { ImportJobDto, ListeningRowDto } from './pendingContracts'

/** Hàm chuyển DTO → domain DUY NHẤT: ApiRepository và mock (qua cùng ApiRepository) đều đi qua đây. */

type JobClipDto = ImportJobDto['clips'][number]
export type { ImportJobDto }
type ClipDraftDto = Schemas['ListeningClipDraft']
type LineDto = Schemas['ListeningLineDraft']
type IssueDto = Schemas['ImportIssue']
type SavedClipDto = Schemas['AdminListeningClip']

export const NO_AUDIO: ClipAudio = { state: 'none', durationSec: null, audioUrl: null, fingerprint: null, error: null }

/** `pending://…` hoặc rỗng nghĩa là chưa có audio (dev seed); không bao giờ đưa vào `<audio>`. */
export const isPlayableAudioUrl = (url: string | null | undefined): url is string => !!url && !url.startsWith('pending://')

export function toLine(dto: LineDto): ListeningLineDraft {
  return { row: dto.row ?? null, speaker: dto.speaker ?? '', en: dto.en ?? '', vi: dto.vi ?? '' }
}

export function toClipDraft(dto: ClipDraftDto): ListeningClipDraft {
  return {
    clipCode: dto.clipCode ?? '',
    row: dto.row ?? null,
    title: dto.title ?? '',
    topic: dto.topic ?? '',
    cefrLevel: dto.cefrLevel ?? '',
    voices: { ...(dto.voices ?? {}) },
    lines: (dto.lines ?? []).map(toLine),
    questions: (dto.questions ?? []).map((q) => ({
      row: q.row ?? null,
      type: q.type ?? '',
      text: q.text ?? '',
      options: [...(q.options ?? [])],
      answer: q.answer ?? '',
      explanation: q.explanation ?? '', evidenceLine: q.evidenceLine ?? null,
    })),
  }
}

/** Domain → DTO của `PATCH /admin/imports/{jobId}/preview`. */
export function fromClipDraft(draft: ListeningClipDraft): ClipDraftDto {
  return {
    clipCode: draft.clipCode,
    row: draft.row,
    title: draft.title,
    topic: draft.topic,
    cefrLevel: draft.cefrLevel,
    voices: { ...draft.voices },
    lines: draft.lines.map((l) => ({ row: l.row, speaker: l.speaker, en: l.en, vi: l.vi })),
    questions: draft.questions.map((q) => ({ row: q.row, type: q.type, text: q.text, options: [...q.options], answer: q.answer, explanation: q.explanation, evidenceLine: q.evidenceLine ?? null })),
  }
}

export const toIssue = (dto: IssueDto): ImportIssue => ({
  clipIndex: dto.clipIndex ?? null,
  row: dto.row ?? null,
  column: dto.column ?? null,
  code: dto.code,
  message: dto.message,
})

/**
 * Audio của một bài trong job (openapi, API-39): `audioStatus` do server quyết — `missing` chưa có, `ready` khớp nội dung hiện tại
 * (lưu được), `out_of_date` nội dung (lời thoại, giọng, cấp) đã đổi so với audio đã tạo, cần tạo lại (BR-37). "Đang tạo" và "lỗi" là
 * trạng thái cục bộ của client trong lúc gọi `…/tts`, server không trả.
 */
export function toAudio(audioStatus: JobClipDto['audioStatus'], dto: JobClipDto['audio']): ClipAudio {
  if (audioStatus === 'missing' || !dto) return NO_AUDIO
  const state: AudioState = audioStatus === 'out_of_date' ? 'stale' : 'ready'
  return {
    state,
    durationSec: dto.durationSec ?? null,
    audioUrl: isPlayableAudioUrl(dto.audioUrl) ? dto.audioUrl : null,
    fingerprint: dto.fingerprint ?? null,
    error: null,
  }
}

export function toJobClip(dto: JobClipDto): JobClip {
  return { draft: toClipDraft(dto.clip), audio: toAudio(dto.audioStatus, dto.audio), savedClipId: dto.savedClipId ?? null }
}

export function toImportJob(dto: ImportJobDto): ImportJob {
  return {
    jobId: dto.jobId,
    status: dto.status,
    attempts: dto.attempts,
    error: dto.error ?? null,
    createdAt: dto.createdAt,
    finishedAt: dto.finishedAt ?? null,
    clips: (dto.clips ?? []).map(toJobClip),
    clipCount: (dto.clips ?? []).length,
    issues: (dto.warnings ?? []).map(toIssue),
  }
}

export function toSavedClip(dto: SavedClipDto): SavedClip {
  const voices = { ...dto.voices }
  const hasAudio = isPlayableAudioUrl(dto.audioUrl) && Object.keys(voices).length > 0
  return {
    clipId: dto.clipId,
    title: dto.title,
    topic: dto.topic,
    cefrLevel: dto.cefrLevel,
    orderIndex: dto.orderIndex,
    status: dto.status,
    durationSec: dto.durationSec ?? null,
    voices,
    lines: dto.lines.map(toLine),
    questions: dto.questions.map((q) => ({
      questionId: q.questionId ?? '',
      row: null,
      type: q.type ?? '',
      text: q.text ?? '',
      options: [...(q.options ?? [])],
      answer: q.answer ?? '',
      explanation: q.explanation ?? '', evidenceLine: q.evidenceLine ?? null,
      active: (q.status ?? 'active') === 'active',
    })),
    audioUrl: hasAudio ? dto.audioUrl! : null,
    hasAudio,
    retiredAt: dto.retiredAt ?? null,
    version: dto.version ?? null,
  }
}

/**
 * Dòng `GET /admin/question-bank?skill=listening` (openapi): `itemId` là id bài nghe, trạng thái `active` = đang dùng (`published`).
 * Thời lượng, trạng thái audio và thứ tự chỉ có khi server trả (API-77), không thì null.
 */
export function toListItem(dto: ListeningRowDto): ListeningListItem {
  return {
    clipId: dto.itemId,
    title: dto.title,
    topic: dto.topic,
    cefrLevel: dto.cefrLevel,
    questionCount: dto.questionCount,
    durationSec: dto.durationSec ?? null,
    status: dto.status === 'retired' ? 'retired' : 'published',
    hasAudio: dto.audioStatus === undefined ? null : dto.audioStatus === 'ready',
    orderIndex: dto.orderIndex ?? null,
    createdAt: dto.createdAt,
  }
}
