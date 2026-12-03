import type { SuspendSpec } from '@/core/ui/lib/suspension'
import type { AppReport, AppReportPage, AppReportQuery, BanResult, UserReport, UserReportPage, UserReportQuery } from './types'

/**
 * Report và Báo lỗi (UC-29): `/admin/reports` và `/admin/app-reports` theo Bảng 6.13 (chưa có trong openapi, xem
 * docs/api-requests.md API-45…49). Lỗi là `ApiRequestError`.
 */
export interface ReportsPort {
  listUser(query: UserReportQuery): Promise<UserReportPage>
  getUser(reportId: string): Promise<UserReport>
  /** Đình chỉ người bị report (Bảng 6.13 gọi là `ban`); đóng luôn mọi report đang mở về người này (UC-29 POST-2). */
  ban(reportId: string, spec: SuspendSpec): Promise<BanResult>
  ignore(reportId: string): Promise<void>
  /** CHỈ MOCK (API-33): Bảng 6.13 không có bỏ qua hàng loạt. */
  ignoreMany(reportIds: string[]): Promise<{ ignored: number }>
  listApp(query: AppReportQuery): Promise<AppReportPage>
  getApp(reportId: string): Promise<AppReport>
  resolveApp(reportId: string, note: string | null): Promise<void>
  dismissApp(reportId: string): Promise<void>
}
