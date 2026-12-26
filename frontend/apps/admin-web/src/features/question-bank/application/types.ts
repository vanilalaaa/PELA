import type { ImportIssue, ListeningClipDraft, ListeningLineDraft, ListeningQuestionDraft } from '@pela/domain'

export type { ImportIssue, ListeningClipDraft, ListeningLineDraft, ListeningQuestionDraft }

export type ImportJobStatus = 'queued' | 'processing' | 'preview_ready' | 'saved' | 'failed' | 'cancelled'

/**
 * Trạng thái audio của một bài nghe trong job. Suy từ `audio.status` (Phụ lục B.8) và `audio.current` của openapi:
 * `stale` = có audio nhưng không còn khớp lời thoại + giọng + cấp hiện tại (server quyết, client không tự so).
 * `generating` chỉ do client đặt trong lúc request tạo audio chạy; server không bao giờ trả giá trị này (API-39).
 */
export type AudioState = 'none' | 'generating' | 'ready' | 'stale' | 'failed'

export interface ClipAudio {
  state: AudioState
  durationSec: number | null
  audioUrl: string | null
  fingerprint: string | null
  error: string | null
}

export interface JobClip {
  draft: ListeningClipDraft
  audio: ClipAudio
  savedClipId: string | null
}

export interface ImportJob {
  jobId: string
  status: ImportJobStatus
  attempts: number
  error: string | null
  createdAt: string
  finishedAt: string | null
  clips: JobClip[]
  /** Số bài trong bản xem trước; dòng tóm tắt (`GET /admin/imports`) chỉ có số này, không có `clips`. */
  clipCount: number
  issues: ImportIssue[]
}

/** Job còn chạy nền thì cần poll. Tạo audio là request đồng bộ nên không làm job "đang chạy" (API-39). */
export const isJobActive = (job: ImportJob) => job.status === 'queued' || job.status === 'processing'

export const isJobEditable = (job: ImportJob) => job.status === 'preview_ready'

export interface AudioPreview {
  clipIndex: number
  audioUrl: string
  durationSec: number
  fingerprint: string
  attempts: number
}

export interface SaveResult {
  jobId: string
  clipIds: string[]
}

export type SavedClipStatus = 'published' | 'retired'

export interface SavedQuestion extends ListeningQuestionDraft {
  questionId: string
  active: boolean
}

/** Bài nghe đã lưu (AdminListeningClip). `hasAudio = false` với audio_url dạng `pending://`/rỗng hoặc voice_config rỗng. */
export interface SavedClip {
  clipId: string
  title: string
  topic: string
  cefrLevel: string
  orderIndex: number
  status: SavedClipStatus
  durationSec: number | null
  voices: Record<string, string>
  lines: ListeningLineDraft[]
  questions: SavedQuestion[]
  /** Chỉ có giá trị khi `hasAudio`; không bao giờ là `pending://`. */
  audioUrl: string | null
  hasAudio: boolean
  retiredAt: string | null
  /** Phiên bản nội dung do server tính (API-93), gửi lại ở `ClipUpdate.baseVersion`; null khi server chưa trả. */
  version: string | null
}

/** Một dòng ở danh sách Question Bank (mỗi dòng một bài nghe). */
export interface ListeningListItem {
  clipId: string
  title: string
  topic: string
  cefrLevel: string
  questionCount: number
  durationSec: number | null
  status: SavedClipStatus
  /** null = server chưa cho biết (API-77). */
  hasAudio: boolean | null
  /** null = server chưa cho biết (API-77): không đổi thứ tự được. */
  orderIndex: number | null
  createdAt: string
}

export interface ListeningListQuery {
  q: string
  topic: string | null
  cefrLevel: string | null
  status: SavedClipStatus | null
  sort: { field: string; dir: 'asc' | 'desc' } | null
  page: number
  pageSize: number
}

export interface Page<T> {
  items: T[]
  total: number
}

export interface VoiceOption {
  name: string
}

/** Giới hạn và danh sách chọn cho màn Listening (API-30; chưa có thì dùng mặc định phía client). */
export interface ListeningOptions {
  voices: string[]
  topics: string[]
  limits: { maxCsvBytes: number; maxTranscriptChars: number; maxSpeakers: number }
}

export type AnswerKey = 'A' | 'B' | 'C' | 'D'

export interface ClipUpdate {
  title?: string
  /** Đổi topic hoặc level: bài xuống cuối nhóm mới (API-40). Đổi level phải kèm `audioToken` tạo với level mới (BR-37). */
  topic?: string
  cefrLevel?: string
  voices?: Record<string, string>
  lines?: ListeningLineDraft[]
  questions?: { questionId: string; text: string; options: string[]; answer: AnswerKey; explanation: string; evidenceLine: number | null }[]
  audioToken?: string
  /** `version` của bản Admin đang sửa: bài đã đổi từ đó thì server trả 409 `CLIP_CHANGED` và không lưu gì (API-93). */
  baseVersion?: string
}

export interface ClipAudioPreview {
  audioToken: string
  fingerprint: string
  audioUrl: string
  durationSec: number
}
