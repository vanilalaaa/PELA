import type { Client, PelaClient } from '@pela/api-contract'

/**
 * DTO TẠM cho Report người dùng và Báo lỗi ứng dụng (UC-29) chưa có trong `docs/api/openapi.yaml`.
 * Nguồn: docs/architecture/Thiet_Ke_Clean_Architect-SRS4.3.md, Bảng 6.13 (đường dẫn `/admin/reports`, `/admin/app-reports`) và
 * Phụ lục B.9 (mẫu đình chỉ), tên trường camelCase theo openapi hiện có; giả định ở docs/api-requests.md (API-45…49).
 * Khi Văn thêm vào openapi: xóa file này, chạy `pnpm gen:api` và đổi import sang `Schemas[…]` / `paths`.
 */

export type ReportReasonDto = 'spam' | 'offensive_name' | 'impersonation' | 'inappropriate_avatar' | 'other'
export type TargetStatusDto = 'active' | 'suspended' | 'pending_deletion' | 'deleted'

export interface ReportPersonDto {
  userId: string
  fullName: string | null
  avatarUrl: string | null
}

export interface ReportTargetDto extends ReportPersonDto {
  username: string | null
  status: TargetStatusDto
  suspendedUntil: string | null
}

/** Một report người dùng: dòng của `GET /admin/reports` và phản hồi của `GET /admin/reports/{reportId}` (API-45, 46). */
export interface UserReportDto {
  reportId: string
  createdAt: string
  reason: ReportReasonDto
  note: string | null
  status: 'open' | 'actioned' | 'dismissed'
  reporter: ReportPersonDto
  target: ReportTargetDto
  openReportsAboutTarget: number
  action: 'ban_temporary' | 'ban_permanent' | null
  banDays: number | null
  resolvedAt: string | null
}

export interface ReportCountsDto {
  open: number
  closed: number
}

export interface UserReportListDto {
  items: UserReportDto[]
  total: number
  counts: ReportCountsDto
}

export interface UserReportListQuery {
  status: 'open' | 'closed'
  reason?: string
  /** Khoảng nửa mở theo `toApiDateRange` (+07:00). */
  from?: string
  to?: string
  sort?: string
  page?: number
  pageSize?: number
}

/** B.9 áp cho report (API-47). `days = null` là vĩnh viễn. */
export interface BanBodyDto {
  days: number | null
  reason: string
}

export interface BanResultDto {
  suspendedUntil: string | null
  closedReports: number
}

export interface ReportIdResultDto {
  reportId: string
}

/** CHỈ MOCK (API-33): không có trong Bảng 6.13. */
export interface IgnoreBatchBodyDto {
  reportIds: string[]
}
export interface IgnoreBatchResultDto {
  ignored: number
}

export type AppCategoryDto = 'bug' | 'wrong_content' | 'suggestion' | 'other'
export type AppSourceDto = 'settings' | 'shake'

export interface AppReportDto {
  reportId: string
  createdAt: string
  category: AppCategoryDto
  source: AppSourceDto
  message: string
  status: 'open' | 'resolved' | 'dismissed'
  context: { screen: string; appVersion: string; platform: string; device: string; os: string }
  reporter: ReportPersonDto | null
  related: { kind: string; id: string; title: string | null } | null
  screenshot: { url: string; fileName: string; sizeBytes: number } | null
  screenshotRemoved: boolean
  resolutionNote: string | null
  resolvedAt: string | null
}

export interface AppReportListDto {
  items: AppReportDto[]
  total: number
  counts: ReportCountsDto
}

export interface AppReportListQuery {
  status: 'open' | 'closed'
  category?: string
  source?: string
  from?: string
  to?: string
  sort?: string
  page?: number
  pageSize?: number
}

export interface ResolveBodyDto {
  note?: string
}

type Json<T> = { 200: { headers: { [name: string]: unknown }; content: { 'application/json': T } } }
type NoParams = { query?: never; header?: never; path?: never; cookie?: never }
type IdPath = { query?: never; header?: never; path: { reportId: string }; cookie?: never }

/** Phần "paths" tạm cho openapi-fetch (cùng dạng openapi-typescript sinh ra). */
export interface PendingPaths {
  '/admin/reports': { get: { parameters: Omit<NoParams, 'query'> & { query: UserReportListQuery }; requestBody?: never; responses: Json<UserReportListDto> } }
  '/admin/reports/{reportId}': { get: { parameters: IdPath; requestBody?: never; responses: Json<UserReportDto> } }
  '/admin/reports/{reportId}/ban': { post: { parameters: IdPath; requestBody: { content: { 'application/json': BanBodyDto } }; responses: Json<BanResultDto> } }
  '/admin/reports/{reportId}/ignore': { post: { parameters: IdPath; requestBody?: never; responses: Json<ReportIdResultDto> } }
  '/admin/reports/ignore-batch': { post: { parameters: NoParams; requestBody: { content: { 'application/json': IgnoreBatchBodyDto } }; responses: Json<IgnoreBatchResultDto> } }
  '/admin/app-reports': { get: { parameters: Omit<NoParams, 'query'> & { query: AppReportListQuery }; requestBody?: never; responses: Json<AppReportListDto> } }
  '/admin/app-reports/{reportId}': { get: { parameters: IdPath; requestBody?: never; responses: Json<AppReportDto> } }
  '/admin/app-reports/{reportId}/resolve': { post: { parameters: IdPath; requestBody: { content: { 'application/json': ResolveBodyDto } }; responses: Json<ReportIdResultDto> } }
  '/admin/app-reports/{reportId}/dismiss': { post: { parameters: IdPath; requestBody?: never; responses: Json<ReportIdResultDto> } }
}

/** Client có kiểu cho các đường dẫn tạm; cùng client (middleware, fetch) đã tạo bằng `createPelaClient`, chỉ đổi kiểu. */
export const pending = (client: PelaClient) => client as unknown as Client<PendingPaths>
