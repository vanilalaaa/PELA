import type { PelaClient } from '@pela/api-contract'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { ReportsPort } from '../application/ports'
import type { UserReportSortParam } from '../application/types'
import { toAppReport, toAppReportPage, toBanResult, toTargetAccount, toUserReport, toUserReportPage } from './reportsMappers'
import type { UserReportDto, UserReportListDto } from './pendingContracts'

/**
 * Report người dùng và Báo lỗi ứng dụng qua `/admin/reports` và `/admin/app-reports` (openapi, PR #45). Ngày lọc gửi `from`/`to`
 * dạng yyyy-mm-dd theo giờ Việt Nam, tính cả hai đầu (C15); luôn xin `include=counts` cho số trên tab. Báo lỗi ứng dụng không có
 * tham số sắp xếp ở openapi nên không gửi.
 */
export function createApiReportsRepository(client: PelaClient): ReportsPort {
  return {
    async listUser(q) {
      const data = await sendRequired(() =>
        client.GET('/admin/reports', {
          params: {
            query: {
              status: q.group,
              reason: q.reason ?? undefined,
              from: q.from ?? undefined,
              to: q.to ?? undefined,
              // Use case đã lọc trường theo enum; gửi nguyên trường để server (thật hoặc giả) là nơi kiểm.
              sort: q.sort ? (`${q.sort.field}:${q.sort.dir}` as UserReportSortParam) : undefined,
              include: 'counts',
              page: q.page,
              limit: q.pageSize,
            },
          },
        }),
      )
      return toUserReportPage(data as UserReportListDto)
    },
    async getUser(reportId) {
      return toUserReport((await sendRequired(() => client.GET('/admin/reports/{reportId}', { params: { path: { reportId } } }))) as UserReportDto)
    },
    async ban(reportId, spec) {
      const body = spec.days === null ? { permanent: true, reason: spec.reason } : { days: spec.days, reason: spec.reason }
      return toBanResult(await sendRequired(() => client.POST('/admin/reports/{reportId}/ban', { params: { path: { reportId } }, body })))
    },
    async ignore(reportId) {
      await sendRequired(() => client.POST('/admin/reports/{reportId}/ignore', { params: { path: { reportId } } }))
    },
    async ignoreMany(reportIds) {
      const out = await sendRequired(() => client.POST('/admin/reports/ignore-batch', { body: { reportIds } }))
      return { succeeded: out.succeeded.length, skipped: out.skipped.length }
    },
    async targetAccount(userId) {
      return toTargetAccount(await sendRequired(() => client.GET('/admin/users/{userId}', { params: { path: { userId } } })))
    },
    async listApp(q) {
      const data = await sendRequired(() =>
        client.GET('/admin/app-reports', {
          params: {
            query: { status: q.group, category: q.category ?? undefined, source: q.source ?? undefined, from: q.from ?? undefined, to: q.to ?? undefined, include: 'counts', page: q.page, limit: q.pageSize },
          },
        }),
      )
      return toAppReportPage(data)
    },
    async getApp(reportId) {
      return toAppReport(await sendRequired(() => client.GET('/admin/app-reports/{reportId}', { params: { path: { reportId } } })))
    },
    async resolveApp(reportId, note) {
      await sendRequired(() => client.POST('/admin/app-reports/{reportId}/resolve', { params: { path: { reportId } }, body: note ? { note } : {} }))
    },
    async dismissApp(reportId) {
      await sendRequired(() => client.POST('/admin/app-reports/{reportId}/dismiss', { params: { path: { reportId } }, body: {} }))
    },
  }
}
