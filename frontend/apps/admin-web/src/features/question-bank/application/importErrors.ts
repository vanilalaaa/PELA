import { ApiRequestError } from '@pela/api-contract'
import type { ImportIssue, WritingField, WritingIssue } from '@pela/domain'

/** Lỗi của luồng nhập Listening đã phân loại; giao diện dịch sang chữ theo `kind` (vi.json `listening.errors.*`). */
export type ImportFailure =
  | { kind: 'fileTooLarge'; maxMb: number | null }
  | { kind: 'unsupportedType' }
  | { kind: 'fileEmpty' }
  | { kind: 'notEditable' }
  | { kind: 'audioOutOfDate'; clipIndexes: number[] }
  | { kind: 'hasErrors'; issues: ImportIssue[] }
  | { kind: 'clipInvalid'; issues: ImportIssue[] }
  | { kind: 'voiceRequired'; speaker: string | null }
  | { kind: 'noClips' }
  | { kind: 'notFound' }
  | { kind: 'regenerationRequired' }
  | { kind: 'clipRetired' }
  | { kind: 'clipMoved' }
  | { kind: 'clipChanged' }
  | { kind: 'ttsQuotaExhausted' }
  | { kind: 'ttsBlocked' }
  | { kind: 'ttsFailed' }
  | { kind: 'itemRetired' }
  | { kind: 'editViaClip' }
  | { kind: 'previewChanged' }
  | { kind: 'sourceDeleted' }
  | { kind: 'notReprocessable' }
  | { kind: 'notCancellable' }
  | { kind: 'objectPathInvalid' }
  | { kind: 'embeddingUnavailable' }
  | { kind: 'itemInvalid'; issues: WritingIssue[] }
  | { kind: 'noItems' }
  | { kind: 'rateLimited' }
  | { kind: 'conflict' }
  | { kind: 'forbidden' }
  | { kind: 'network' }
  | { kind: 'server' }
  | { kind: 'unknown' }

const MB = 1024 * 1024

function field<T>(details: unknown, key: string): T | undefined {
  if (typeof details !== 'object' || details === null) return undefined
  return (details as Record<string, unknown>)[key] as T | undefined
}

function issuesOf(details: unknown): ImportIssue[] {
  const raw = field<unknown[]>(details, 'issues')
  if (!Array.isArray(raw)) return []
  return raw.flatMap((r) => {
    if (typeof r !== 'object' || r === null) return []
    const i = r as Record<string, unknown>
    if (typeof i.code !== 'string') return []
    return [
      {
        clipIndex: typeof i.clipIndex === 'number' ? i.clipIndex : null,
        row: typeof i.row === 'number' ? i.row : null,
        column: typeof i.column === 'string' ? i.column : null,
        code: i.code,
        message: typeof i.message === 'string' ? i.message : undefined,
      },
    ]
  })
}

const WRITING_FIELDS: readonly string[] = ['text', 'scoringNote', 'minWords', 'maxWords', 'wordRange', 'topic', 'cefrLevel', 'questionType']

/**
 * Lỗi theo thẻ Writing (UC-19 bước lưu): openapi trả `details` là mảng `[{itemIndex, field, code}]` (VALIDATION_FAILED); bản cũ để
 * trong `details.issues`. Giữ (itemIndex, field, code); phần tử sai khuôn bị bỏ.
 */
export function writingIssuesOf(details: unknown): WritingIssue[] {
  const raw = Array.isArray(details) ? details : field<unknown[]>(details, 'issues')
  if (!Array.isArray(raw)) return []
  return raw.flatMap((r) => {
    if (typeof r !== 'object' || r === null) return []
    const i = r as Record<string, unknown>
    if (typeof i.code !== 'string') return []
    // Sửa một đề (`PATCH /admin/question-bank/{itemId}`) trả `[{field, code}]` không có itemIndex: thuộc về đề duy nhất (0).
    const itemIndex = typeof i.itemIndex === 'number' ? i.itemIndex : typeof i.field === 'string' && WRITING_FIELDS.includes(i.field) ? 0 : null
    if (itemIndex === null) return []
    return [{ itemIndex, field: (WRITING_FIELDS.includes(String(i.field)) ? i.field : 'text') as WritingField, code: i.code, message: typeof i.message === 'string' ? i.message : undefined }]
  })
}

/** Ánh xạ mọi lỗi của luồng nhập/tạo audio/lưu/sửa bài nghe (UC-19 E1–E3). Mã theo openapi; 413/415 vẫn được nhận. */
export function mapImportError(error: unknown): ImportFailure {
  if (!(error instanceof ApiRequestError)) return { kind: 'unknown' }
  const { status, code, details } = error
  if (status === 0) return { kind: 'network' }
  if (status === 503 && code === 'EMBEDDING_UNAVAILABLE') return { kind: 'embeddingUnavailable' }
  if (status === 413 || code === 'FILE_TOO_LARGE') {
    const maxBytes = field<number>(details, 'maxBytes')
    return { kind: 'fileTooLarge', maxMb: typeof maxBytes === 'number' ? Math.round((maxBytes / MB) * 10) / 10 : null }
  }
  if (status === 415 || code === 'UNSUPPORTED_FILE_TYPE' || code === 'UNSUPPORTED_IMPORT_KIND') return { kind: 'unsupportedType' }
  if (code === 'VALIDATION_FAILED') {
    // `objectPath` không thuộc thư mục tải lên của Admin này (API-34).
    if (Array.isArray(details) && details.some((d) => typeof d === 'object' && d !== null && (d as Record<string, unknown>).code === 'OBJECT_PATH_INVALID')) return { kind: 'objectPathInvalid' }
    const issues = writingIssuesOf(details)
    if (issues.length > 0) return { kind: 'itemInvalid', issues }
  }
  switch (code) {
    case 'FILE_EMPTY':
      return { kind: 'fileEmpty' }
    case 'IMPORT_NOT_EDITABLE':
      return { kind: 'notEditable' }
    case 'AUDIO_OUT_OF_DATE': {
      const idx = field<unknown[]>(details, 'clipIndexes')
      return { kind: 'audioOutOfDate', clipIndexes: Array.isArray(idx) ? idx.filter((n): n is number => typeof n === 'number') : [] }
    }
    case 'IMPORT_HAS_ERRORS':
      return { kind: 'hasErrors', issues: issuesOf(details) }
    case 'LISTENING_CLIP_INVALID':
      return { kind: 'clipInvalid', issues: issuesOf(details) }
    case 'VOICE_REQUIRED':
      return { kind: 'voiceRequired', speaker: field<string>(details, 'speaker') ?? null }
    case 'WRITING_ITEM_INVALID':
      return { kind: 'itemInvalid', issues: writingIssuesOf(details) }
    case 'NO_ITEMS':
      return { kind: 'noItems' }
    case 'NO_CLIPS':
      return { kind: 'noClips' }
    case 'IMPORT_JOB_NOT_FOUND':
    case 'IMPORT_NOT_FOUND':
    case 'CLIP_NOT_FOUND':
    case 'ITEM_NOT_FOUND':
    case 'QUESTION_NOT_FOUND':
      return { kind: 'notFound' }
    case 'AUDIO_REGENERATION_REQUIRED':
      return { kind: 'regenerationRequired' }
    case 'CLIP_RETIRED':
      return { kind: 'clipRetired' }
    case 'CLIP_MOVED':
      return { kind: 'clipMoved' }
    case 'CLIP_CHANGED':
      return { kind: 'clipChanged' }
    // API-92: hết lượt trong ngày thì thử lại vô ích tới hôm sau; còn lại như 429 thường
    case 'TTS_RATE_LIMITED':
      return field<boolean>(details, 'dailyQuotaExhausted') === true ? { kind: 'ttsQuotaExhausted' } : { kind: 'rateLimited' }
    // API-92: bộ lọc an toàn chặn thì gửi lại cùng lời thoại vẫn bị chặn, phải sửa lời thoại
    case 'TTS_FAILED':
      return field<string>(details, 'kind') === 'SAFETY_BLOCKED' ? { kind: 'ttsBlocked' } : { kind: 'ttsFailed' }
    case 'QUESTION_RETIRED':
      return { kind: 'itemRetired' }
    case 'EDIT_LISTENING_VIA_CLIP':
      return { kind: 'editViaClip' }
    case 'IMPORT_PREVIEW_CHANGED':
      return { kind: 'previewChanged' }
    case 'IMPORT_SOURCE_DELETED':
      return { kind: 'sourceDeleted' }
    case 'IMPORT_NOT_REPROCESSABLE':
      return { kind: 'notReprocessable' }
    case 'IMPORT_NOT_CANCELLABLE':
      return { kind: 'notCancellable' }
  }
  if (status === 429) return { kind: 'rateLimited' }
  if (status === 409) return { kind: 'conflict' }
  if (status === 403) return { kind: 'forbidden' }
  if (status >= 500) return { kind: 'server' }
  return { kind: 'unknown' }
}

/** Lỗi nên có nút tải lại (dữ liệu đã đổi bởi người khác hoặc ở tab khác). */
export const needsReload = (f: ImportFailure) =>
  f.kind === 'conflict' || f.kind === 'notEditable' || f.kind === 'notFound' || f.kind === 'previewChanged' || f.kind === 'clipMoved' || f.kind === 'clipChanged' || f.kind === 'itemRetired' || f.kind === 'clipRetired'
