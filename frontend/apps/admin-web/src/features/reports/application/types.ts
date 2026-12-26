import type { paths } from '@pela/api-contract'
import { sortFields, type SortFieldOf } from '@/core/application/sortContract'

/** 5 lý do report người dùng (SRS 4.1.34 `user_report.reason`). */
export const REPORT_REASONS = ['spam', 'offensive_name', 'impersonation', 'inappropriate_avatar', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]

/** Nhóm của hai tab con: Chưa xử lý (`open`) và Đã xử lý (`closed` = đã đình chỉ hoặc đã bỏ qua). */
export const REPORT_GROUPS = ['open', 'closed'] as const
export type ReportGroup = (typeof REPORT_GROUPS)[number]

/** Trạng thái hiện tại của người bị report; `deleted` = tài khoản đã xóa hẳn (UC-29 E1). Hiển thị đúng giá trị server trả. */
export type TargetStatus = 'active' | 'suspended' | 'pending_deletion' | 'deleted'

export interface ReportPerson {
  userId: string
  fullName: string | null
  avatarUrl: string | null
}

export interface ReportTarget extends ReportPerson {
  username: string | null
  status: TargetStatus
  /**
   * Chỉ khi `suspended`: ngày hết hạn, null = vĩnh viễn, undefined = server không trả (API-74 chưa có: dòng bảng chỉ ghi
   * "Đang bị đình chỉ", drawer hỏi thêm `targetAccount`).
   */
  suspendedUntil: string | null | undefined
}

export interface UserReport {
  reportId: string
  createdAt: string
  reason: ReportReason
  note: string | null
  status: 'open' | 'actioned' | 'dismissed'
  reporter: ReportPerson
  target: ReportTarget
  /** Số report đang mở về người bị report (UC-29 bước 2). */
  openReportsAboutTarget: number
  /** Khi đã đóng: `ban_temporary` / `ban_permanent` nếu bị đình chỉ, null nếu bỏ qua hoặc tự đóng. */
  action: 'ban_temporary' | 'ban_permanent' | null
  banDays: number | null
  resolvedAt: string | null
}

export interface ReportCounts {
  open: number
  closed: number
}

/** Tham số `sort` của `GET /admin/reports` theo openapi (enum `createdAt:asc|desc`). */
export type UserReportSortParam = NonNullable<NonNullable<paths['/admin/reports']['get']['parameters']['query']>['sort']>
/** Trường sắp xếp rút từ enum trên; báo lỗi ứng dụng (`/admin/app-reports`) không có tham số sắp xếp. */
export const REPORT_SORT_FIELDS = sortFields<SortFieldOf<UserReportSortParam>>({ createdAt: true })

export interface Sort {
  field: string
  dir: 'asc' | 'desc'
}

export interface UserReportQuery {
  group: ReportGroup
  reason: ReportReason | null
  from: string | null
  to: string | null
  sort: Sort | null
  page: number
  pageSize: number
}

export interface UserReportPage {
  items: UserReport[]
  total: number
  /** Số theo nhóm (gửi `include=counts`); null nếu server không trả. */
  counts: ReportCounts | null
}

/** Trạng thái đình chỉ hiện tại của người bị report, đọc từ chi tiết tài khoản. */
export interface TargetAccount {
  status: TargetStatus
  suspendedUntil: string | null
  /** Report VỀ người này, tối đa 10 gần nhất (`reportsAbout` của `GET /admin/users/{userId}`), `total` là tổng số (GAP-127). */
  reportsAbout: { total: number; items: UserReport[] }
}

export interface BanResult {
  suspendedUntil: string | null
  /** Số report đang mở về người này đã đóng cùng lúc (gồm report đang xử lý). */
  closedReports: number
}

/** 4 loại và 2 nguồn của báo lỗi ứng dụng (SRS 4.1.40). */
export const APP_CATEGORIES = ['bug', 'wrong_content', 'suggestion', 'other'] as const
export type AppCategory = (typeof APP_CATEGORIES)[number]
export const APP_SOURCES = ['settings', 'shake'] as const
export type AppSource = (typeof APP_SOURCES)[number]

export interface AppReport {
  reportId: string
  createdAt: string
  category: AppCategory
  source: AppSource
  message: string
  status: 'open' | 'resolved' | 'dismissed'
  context: { screen: string; appVersion: string; platform: string; device: string; os: string }
  /** Null khi người gửi đã xóa tài khoản. */
  reporter: ReportPerson | null
  /** Câu hỏi hoặc bài nghe liên quan (openapi `related.type`); loại chưa có trang trong Question Bank thì giao diện ẩn nút mở. */
  related: { kind: 'question' | 'clip'; id: string; title: string | null } | null
  /** URL ký 5 phút (SEC-7); null nếu không có hoặc đã xóa khi report đóng (DI-7). */
  screenshot: { url: string } | null
  resolutionNote: string | null
  resolvedAt: string | null
}

export interface AppReportQuery {
  group: ReportGroup
  category: AppCategory | null
  source: AppSource | null
  from: string | null
  to: string | null
  sort: Sort | null
  page: number
  pageSize: number
}

export interface AppReportPage {
  items: AppReport[]
  total: number
  counts: ReportCounts | null
}
