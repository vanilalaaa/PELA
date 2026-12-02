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
