import type { SuspendSpec } from '@/core/ui/lib/suspension'
import { canBanReport, canIgnoreReport, isOpenAppReport } from './reportActions'
import type { ReportsPort } from './ports'
import type { AppReport, AppReportPage, AppReportQuery, BanResult, UserReport, UserReportPage, UserReportQuery } from './types'

export interface IgnoreManyOutcome {
  done: number
  skipped: number
}

export interface ReportsUseCases {
  /** Bỏ qua hàng loạt (API-33) chỉ có khi chạy mock; ở chế độ API thật giao diện ẩn nút. */
  bulkIgnoreEnabled: boolean
  listUser(query: UserReportQuery): Promise<UserReportPage>
  getUser(reportId: string): Promise<UserReport>
  /** Chỉ khi report còn mở và người bị report đang hoạt động; ngược lại là lỗi lập trình (giao diện không cho bấm). */
  ban(report: UserReport, spec: SuspendSpec): Promise<BanResult>
  ignore(report: UserReport): Promise<void>
  /** Chỉ gửi report còn mở; `skipped` = số chọn − số server xử lý. */
  ignoreMany(reports: readonly UserReport[]): Promise<IgnoreManyOutcome>
  listApp(query: AppReportQuery): Promise<AppReportPage>
  getApp(reportId: string): Promise<AppReport>
  resolveApp(report: AppReport, note: string): Promise<void>
  dismissApp(report: AppReport): Promise<void>
}

export function createReportsUseCases(port: ReportsPort, options: { bulkIgnore: boolean }): ReportsUseCases {
  return {
    bulkIgnoreEnabled: options.bulkIgnore,
    listUser: (q) => port.listUser(q),
    getUser: (id) => port.getUser(id),
    async ban(report, spec) {
      if (!canBanReport(report)) throw new Error('Report cannot be actioned in its current state')
      return port.ban(report.reportId, spec)
    },
    async ignore(report) {
      if (!canIgnoreReport(report)) throw new Error('Report is already closed')
      await port.ignore(report.reportId)
    },
    async ignoreMany(reports) {
      if (!options.bulkIgnore) throw new Error('Bulk ignore is not available against the real API (API-33)')
      const eligible = reports.filter(canIgnoreReport)
      if (eligible.length === 0) return { done: 0, skipped: reports.length }
      const out = await port.ignoreMany(eligible.map((r) => r.reportId))
      return { done: out.ignored, skipped: reports.length - out.ignored }
    },
    listApp: (q) => port.listApp(q),
    getApp: (id) => port.getApp(id),
    async resolveApp(report, note) {
      if (!isOpenAppReport(report)) throw new Error('App report is already closed')
      const trimmed = note.trim()
      await port.resolveApp(report.reportId, trimmed === '' ? null : trimmed)
    },
    async dismissApp(report) {
      if (!isOpenAppReport(report)) throw new Error('App report is already closed')
      await port.dismissApp(report.reportId)
    },
  }
}
