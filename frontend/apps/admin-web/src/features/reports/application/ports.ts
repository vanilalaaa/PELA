import type { SuspendSpec } from '@/core/ui/lib/suspension'
import type { AppReport, AppReportPage, AppReportQuery, BanResult, TargetAccount, UserReport, UserReportPage, UserReportQuery } from './types'

/**
 * Report và Báo lỗi (UC-29): `/admin/reports` và `/admin/app-reports` theo openapi (PR #45). Lỗi là `ApiRequestError`.
 */
export interface ReportsPort {
  listUser(query: UserReportQuery): Promise<UserReportPage>
  getUser(reportId: string): Promise<UserReport>
  /** Đình chỉ người bị report (Bảng 6.13 gọi là `ban`); đóng luôn mọi report đang mở về người này (UC-29 POST-2). */
  ban(reportId: string, spec: SuspendSpec): Promise<BanResult>
  ignore(reportId: string): Promise<void>
  /** API-33: mỗi report xử lý riêng; report đã đóng hoặc không tồn tại vào `skipped`. */
  ignoreMany(reportIds: string[]): Promise<{ succeeded: number; skipped: number }>
  /** Trạng thái đình chỉ hiện tại của người bị report (`GET /admin/users/{userId}`); dùng khi report không kèm ngày hết hạn (API-74). */
  targetAccount(userId: string): Promise<TargetAccount>
  listApp(query: AppReportQuery): Promise<AppReportPage>
  getApp(reportId: string): Promise<AppReport>
  resolveApp(reportId: string, note: string | null): Promise<void>
  dismissApp(reportId: string): Promise<void>
}
