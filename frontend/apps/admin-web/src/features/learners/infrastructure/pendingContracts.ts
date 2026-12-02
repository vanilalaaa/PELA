import type { Client, PelaClient, Schemas } from '@pela/api-contract'

/**
 * DTO TẠM cho phần Tài khoản người học (UC-16) chưa có trong `docs/api/openapi.yaml`.
 * Nguồn: docs/architecture/Thiet_Ke_Clean_Architect-SRS4.3.md, Bảng 6.13 (đường dẫn) và Phụ lục B.9 (mẫu suspend), tên trường
 * camelCase theo openapi hiện có; các giả định ghi ở docs/api-requests.md (API-41…44).
 * Khi Văn thêm vào openapi: xóa file này, chạy `pnpm gen:api` và đổi import sang `Schemas[…]` / `paths`.
 */

/** `users.status` của openapi (`unverified` không bao giờ xuất hiện ở danh sách Admin: API-41). */
export type LearnerStatusDto = 'active' | 'suspended' | 'pending_deletion'

/** Một dòng của `GET /admin/users` (API-41). */
export interface AdminUserListItemDto {
  userId: string
  fullName: string
  email: string
  avatarUrl: string | null
  createdAt: string
  cefrLevel: Schemas['CefrLevel'] | null
  lessonsCompleted: number
  status: LearnerStatusDto
  /** Chỉ khi `suspended`; null = vĩnh viễn. */
  suspendedUntil: string | null
  suspendReason: string | null
  /** Chỉ khi `pending_deletion`: ngày xóa vĩnh viễn (BR-33). */
  deletionScheduledAt: string | null
}

export interface AdminUserListDto {
  items: AdminUserListItemDto[]
  total: number
  /** Số ngày chờ xóa vĩnh viễn (BR-33, DI-3), để hộp Xóa nêu đúng số từ server. */
  deletionGraceDays: number
}

export interface AdminUserListQuery {
  q?: string
  status?: LearnerStatusDto
  cefrLevel?: string
  /** Khoảng nửa mở theo `toApiDateRange` (+07:00). */
  registeredFrom?: string
  registeredTo?: string
  /** `trường:asc|desc`. */
  sort?: string
  page?: number
  pageSize?: number
}

export type LearnerActivityKindDto = 'lesson_completed' | 'challenge_completed' | 'final_test_passed' | 'final_test_failed' | 'writing_graded' | 'listening_completed'

export interface LearnerActivityDto {
  activityId: string
  kind: LearnerActivityKindDto
  title: string
  stars: number
  occurredAt: string
}

/** `user_report.reason` (5 lý do theo SRS) và `user_report.status` của schema DB. */
export type ReportReasonDto = 'spam' | 'offensive_name' | 'impersonation' | 'inappropriate_avatar' | 'other'

export interface LearnerReportBriefDto {
  reportId: string
  reason: ReportReasonDto
  status: 'open' | 'actioned' | 'dismissed'
  createdAt: string
}

export interface LearnerReportBlockDto {
  total: number
  /** Tối đa 10 report gần nhất. */
  items: LearnerReportBriefDto[]
}

/** `GET /admin/users/{userId}` (API-42). */
export interface AdminUserDetailDto extends AdminUserListItemDto {
  username: string | null
  nativeLanguage: string | null
  deletionGraceDays: number
  progress: { stars: number; streakDays: number; lessonsCompleted: number }
  /** Tối đa 20 mục gần nhất. */
  activity: LearnerActivityDto[]
  /** Report **về** người này; `openCount` là số đang mở. */
  reportsAbout: LearnerReportBlockDto & { openCount: number }
  /** Report **do** người này gửi. */
  reportsBy: LearnerReportBlockDto
}

/** B.9 (API-43). `days = null` là vĩnh viễn. */
export interface SuspendBodyDto {
  userIds: string[]
  days: number | null
  reason: string
}

export interface SuspendResultDto {
  suspended: number
  suspendedUntil: string | null
}

export interface UnsuspendBodyDto {
  userIds: string[]
}

export interface UnsuspendResultDto {
  unsuspended: number
}

/** `DELETE /admin/users/{userId}` (API-44). */
export interface DeleteUserResultDto {
  userId: string
  deletionScheduledAt: string
}

type Json<T> = { 200: { headers: { [name: string]: unknown }; content: { 'application/json': T } } }

/** Phần "paths" tạm cho openapi-fetch (cùng dạng openapi-typescript sinh ra). */
export interface PendingPaths {
  '/admin/users': {
    get: {
      parameters: { query: AdminUserListQuery; header?: never; path?: never; cookie?: never }
      requestBody?: never
      responses: Json<AdminUserListDto>
    }
  }
  '/admin/users/{userId}': {
    get: {
      parameters: { query?: never; header?: never; path: { userId: string }; cookie?: never }
      requestBody?: never
      responses: Json<AdminUserDetailDto>
    }
    delete: {
      parameters: { query?: never; header?: never; path: { userId: string }; cookie?: never }
      requestBody?: never
      responses: Json<DeleteUserResultDto>
    }
  }
  '/admin/users/suspend': {
    post: {
      parameters: { query?: never; header?: never; path?: never; cookie?: never }
      requestBody: { content: { 'application/json': SuspendBodyDto } }
      responses: Json<SuspendResultDto>
    }
  }
  '/admin/users/unsuspend': {
    post: {
      parameters: { query?: never; header?: never; path?: never; cookie?: never }
      requestBody: { content: { 'application/json': UnsuspendBodyDto } }
      responses: Json<UnsuspendResultDto>
    }
  }
}

/**
 * Client có kiểu cho các đường dẫn tạm. Cùng một client (cùng middleware, cùng fetch) đã tạo bằng `createPelaClient`;
 * chỉ đổi kiểu, không đổi hành vi lúc chạy.
 */
export const pending = (client: PelaClient) => client as unknown as Client<PendingPaths>
