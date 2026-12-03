import type { Client, PelaClient, Schemas } from '@pela/api-contract'

/**
 * DTO TẠM cho phần Question Bank · Listening chưa có trong `docs/api/openapi.yaml`.
 * Nguồn: docs/architecture/Thiet_Ke_Clean_Architect-SRS4.3.md, Bảng 6.13 (đường dẫn) và Phụ lục B.8 (mẫu), tên trường camelCase
 * theo openapi hiện có; các giả định ghi ở docs/api-requests.md ("Giả định đang dùng").
 * Khi Văn thêm vào openapi: xóa file này, chạy `pnpm gen:api` và đổi import sang `Schemas[…]` / `paths`.
 */

type ImportJobDto = Schemas['ImportJob']

/**
 * B.8 `audio_status`, mở rộng `ImportJob.clips[].audio` của openapi (giữ nguyên `current`). API-39 (docs/api-requests.md).
 */
export interface PendingAudioFields {
  /**
   * none | ready | failed. KHÔNG có `generating`: backend sinh audio đồng bộ trong `POST …/clips/{clipIndex}/tts` và không bao giờ
   * trả trạng thái đang tạo, nên "Đang tạo" là trạng thái của client trong lúc request chạy, không đọc từ server (API-39).
   */
  status?: 'none' | 'ready' | 'failed'
  /** URL ký hạn để nghe lại khi mở lại bản xem trước (API-39). Có thể thiếu dù audio khớp: vẫn là "Đã có audio". */
  audioUrl?: string | null
  error?: string | null
}

/** Bảng 6.13: `POST /admin/imports/{job_id}/reprocess` (một mục hoặc cả job). */
export interface ReprocessBodyDto {
  /** Bỏ trống hoặc null = cả job. */
  clipIndex?: number | null
}

/** Bảng 6.13: `GET /admin/question-bank?skill=listening`: mỗi dòng là một bài nghe. */
export interface QuestionBankListItemDto {
  clipId: string
  title: string
  topic: string
  cefrLevel: Schemas['CefrLevel']
  questionCount: number
  durationSec: number | null
  orderIndex: number
  status: 'published' | 'retired'
  /** missing = chưa có audio (audio_url dạng `pending://` hoặc rỗng). */
  audioStatus: 'ready' | 'missing'
  createdAt: string
}

export interface QuestionBankListDto {
  items: QuestionBankListItemDto[]
  total: number
}

export interface QuestionBankListQuery {
  skill: 'listening'
  q?: string
  topic?: string
  cefrLevel?: string
  status?: 'published' | 'retired'
  sort?: string
  page?: number
  pageSize?: number
}


// ---------------------------------------------------------------------------------------------------------------------
// Writing (UC-19, BR-34, BR-25): API-34…API-37 trong docs/api-requests.md. Mọi thứ dưới đây chưa có trong openapi.
// ---------------------------------------------------------------------------------------------------------------------

/** `POST /admin/imports` với `kind = writing_file`, sau khi tải tệp lên signed URL (`/admin/uploads`, core/infrastructure/http/signedUpload.ts). */
export interface WritingImportRequestDto {
  kind: 'writing_file'
  objectPath: string
  fileName: string
}

export interface WritingItemDto {
  text: string
  scoringNote: string
  noteSource: 'file' | 'ai'
  minWords: number
  maxWords: number
  topic: string
  cefrLevel: string
  questionType: string
  /** Server tính (RAG.Embed); client chỉ hiện cảnh báo. */
  duplicates: { itemId: string; similarity: number }[]
  /** Server tính: thẻ đã khác kết quả trích gốc. Client không gửi. */
  edited?: boolean
}

export interface WritingIssueDto {
  /** null = lỗi cả file. */
  itemIndex: number | null
  field: string
  code: string
  message?: string
}

export interface WritingImportJobDto {
  jobId: string
  kind: 'writing_file'
  status: 'queued' | 'processing' | 'preview_ready' | 'saved' | 'failed' | 'cancelled'
  attempts: number
  error: string | null
  createdAt: string
  finishedAt: string | null
  fileName: string
  items: WritingItemDto[]
  warnings: WritingIssueDto[]
  savedItemIds?: string[]
}

export interface WritingSaveResultDto {
  jobId: string
  itemIds: string[]
}

/** Đề đã lưu (`GET/PATCH /admin/question-bank/{item_id}`); dòng ở danh sách không có `scoringNote`, `retiredAt`. */
export interface WritingSavedItemDto {
  itemId: string
  text: string
  scoringNote: string
  topic: string
  cefrLevel: string
  questionType: string
  minWords: number
  maxWords: number
  status: 'active' | 'retired'
  createdAt: string
  retiredAt: string | null
}

export type WritingListItemDto = Omit<WritingSavedItemDto, 'scoringNote' | 'retiredAt'>

export interface WritingListDto {
  items: WritingListItemDto[]
  total: number
}

export interface WritingListQueryDto {
  skill: 'writing'
  q?: string
  topic?: string
  cefrLevel?: string
  questionType?: string
  status?: 'active' | 'retired'
  sort?: string
  page?: number
  pageSize?: number
}

export interface WritingItemInputDto {
  text: string
  scoringNote: string
  topic: string
  cefrLevel: string
  questionType: string
  minWords: number
  maxWords: number
}

type NoParams = { query?: never; header?: never; path?: never; cookie?: never }
type JobPath = { query?: never; header?: never; path: { jobId: string }; cookie?: never }
type ItemPath = { query?: never; header?: never; path: { itemId: string }; cookie?: never }
type Body<T> = { content: { 'application/json': T } }
type Reply<T, S extends number = 200> = { [K in S]: { headers: { [name: string]: unknown }; content: { 'application/json': T } } }

/** Phần "paths" tạm của Writing (cùng dạng openapi-typescript sinh ra). */
export interface WritingPaths {
  '/admin/imports': { post: { parameters: NoParams; requestBody: Body<WritingImportRequestDto>; responses: Reply<WritingImportJobDto, 202> } }
  '/admin/imports/{jobId}': { get: { parameters: JobPath; requestBody?: never; responses: Reply<WritingImportJobDto> } }
  '/admin/imports/{jobId}/preview': { patch: { parameters: JobPath; requestBody: Body<{ items: WritingItemDto[] }>; responses: Reply<WritingImportJobDto> } }
  '/admin/imports/{jobId}/reprocess': { post: { parameters: JobPath; requestBody: Body<{ itemIndex?: number | null }>; responses: Reply<WritingImportJobDto> } }
  '/admin/imports/{jobId}/cancel': { post: { parameters: JobPath; requestBody?: never; responses: Reply<WritingImportJobDto> } }
  '/admin/imports/{jobId}/save': { post: { parameters: JobPath; requestBody?: never; responses: Reply<WritingSaveResultDto> } }
  '/admin/question-bank': {
    get: { parameters: { query: WritingListQueryDto; header?: never; path?: never; cookie?: never }; requestBody?: never; responses: Reply<WritingListDto> }
    post: { parameters: NoParams; requestBody: Body<WritingItemInputDto>; responses: Reply<WritingSavedItemDto, 201> }
  }
  '/admin/question-bank/{itemId}': {
    get: { parameters: ItemPath; requestBody?: never; responses: Reply<WritingSavedItemDto> }
    patch: { parameters: ItemPath; requestBody: Body<WritingItemInputDto>; responses: Reply<WritingSavedItemDto> }
  }
  '/admin/question-bank/{itemId}/retire': { post: { parameters: ItemPath; requestBody?: never; responses: Reply<WritingSavedItemDto> } }
}

/** Như `pending`, cho các đường dẫn Writing. */
export const pendingWriting = (client: PelaClient) => client as unknown as Client<WritingPaths>

/** Phần "paths" tạm cho openapi-fetch (cùng dạng openapi-typescript sinh ra). */
export interface PendingPaths {
  '/admin/imports/{jobId}/reprocess': {
    post: {
      parameters: { query?: never; header?: never; path: { jobId: string }; cookie?: never }
      requestBody: { content: { 'application/json': ReprocessBodyDto } }
      responses: { 200: { headers: { [name: string]: unknown }; content: { 'application/json': ImportJobDto } } }
    }
  }
  '/admin/imports/{jobId}/cancel': {
    post: {
      parameters: { query?: never; header?: never; path: { jobId: string }; cookie?: never }
      requestBody?: never
      responses: { 200: { headers: { [name: string]: unknown }; content: { 'application/json': ImportJobDto } } }
    }
  }
  '/admin/question-bank': {
    get: {
      parameters: { query: QuestionBankListQuery; header?: never; path?: never; cookie?: never }
      requestBody?: never
      responses: { 200: { headers: { [name: string]: unknown }; content: { 'application/json': QuestionBankListDto } } }
    }
  }
}

/**
 * Client có kiểu cho các đường dẫn tạm. Cùng một client (cùng middleware, cùng fetch) đã tạo bằng `createPelaClient`;
 * chỉ đổi kiểu, không đổi hành vi lúc chạy.
 */
export const pending = (client: PelaClient) => client as unknown as Client<PendingPaths>
