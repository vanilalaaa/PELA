import type { PelaClient } from '@pela/api-contract'
import { toApiDateRange } from '@/core/format'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { ReportsPort } from '../application/ports'
import { toAppReport, toAppReportPage, toUserReport, toUserReportPage } from './reportsMappers'
import { pending } from './pendingContracts'

const sortParam = (s: { field: string; dir: string } | null) => (s ? `${s.field}:${s.dir}` : undefined)

/** Report người dùng và Báo lỗi ứng dụng qua `/admin/reports` và `/admin/app-reports` (Bảng 6.13, API-45…49). */
export function createApiReportsRepository(client: PelaClient): ReportsPort {
  const api = pending(client)
  return {
    async listUser(q) {
      const range = toApiDateRange(q.from, q.to)
      const data = await sendRequired(() =>
        api.GET('/admin/reports', {
          params: { query: { status: q.group, reason: q.reason ?? undefined, from: range.from ?? undefined, to: range.to ?? undefined, sort: sortParam(q.sort), page: q.page, pageSize: q.pageSize } },
        }),
      )
      return toUserReportPage(data)
    },
    async getUser(reportId) {
      return toUserReport(await sendRequired(() => api.GET('/admin/reports/{reportId}', { params: { path: { reportId } } })))
    },
    async ban(reportId, spec) {
      return sendRequired(() => api.POST('/admin/reports/{reportId}/ban', { params: { path: { reportId } }, body: { days: spec.days, reason: spec.reason } }))
    },
    async ignore(reportId) {
      await sendRequired(() => api.POST('/admin/reports/{reportId}/ignore', { params: { path: { reportId } } }))
    },
    // CHỈ MOCK (API-33): ở chế độ API thật use case không gọi hàm này (giao diện ẩn nút).
    async ignoreMany(reportIds) {
      return sendRequired(() => api.POST('/admin/reports/ignore-batch', { body: { reportIds } }))
    },
    async listApp(q) {
      const range = toApiDateRange(q.from, q.to)
      const data = await sendRequired(() =>
        api.GET('/admin/app-reports', {
          params: {
            query: { status: q.group, category: q.category ?? undefined, source: q.source ?? undefined, from: range.from ?? undefined, to: range.to ?? undefined, sort: sortParam(q.sort), page: q.page, pageSize: q.pageSize },
          },
        }),
      )
      return toAppReportPage(data)
    },
    async getApp(reportId) {
      return toAppReport(await sendRequired(() => api.GET('/admin/app-reports/{reportId}', { params: { path: { reportId } } })))
    },
    async resolveApp(reportId, note) {
      await sendRequired(() => api.POST('/admin/app-reports/{reportId}/resolve', { params: { path: { reportId } }, body: note ? { note } : {} }))
    },
    async dismissApp(reportId) {
      await sendRequired(() => api.POST('/admin/app-reports/{reportId}/dismiss', { params: { path: { reportId } } }))
    },
  }
}
