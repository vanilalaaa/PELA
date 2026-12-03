import data from '@pela/fixtures/mock/reports-admin.json'
import { describe, expect, it } from 'vitest'
import { createMockReportsServer } from './mock/mockReportsServer'
import { toAppReportPage, toUserReport, toUserReportPage } from './reportsMappers'
import type { AppReportListDto, UserReportDto, UserReportListDto } from './pendingContracts'

const NOW = Date.parse('2026-12-03T05:00:00Z')
const get = async (server: ReturnType<typeof createMockReportsServer>, path: string) => (await server.fetch(new Request(`http://x/v1${path}`))).json()

describe('hợp đồng fixture Report', () => {
  it('26 report người dùng, 11 báo lỗi; mọi tham chiếu người dùng đều có trong accounts hoặc là tài khoản đã xóa/học viên của mock Tài khoản', () => {
    expect([data.userReports.length, data.appReports.length]).toEqual([26, 11])
    const known = new Set(data.accounts.map((a) => a.ref))
    for (const r of data.userReports) {
      expect(r.reporter === r.target).toBe(false)
      for (const ref of [r.reporter, r.target]) expect(known.has(ref) || ref.startsWith('gone:')).toBe(true)
    }
    expect(new Set(data.userReports.map((r) => r.k)).size).toBe(26)
    // Lý do "khác" luôn có ghi chú (SRS 4.1.34).
    for (const r of data.userReports.filter((x) => x.reason === 'other')) expect('note' in r && r.note).toBeTruthy()
  })

  it('mỗi dòng danh sách và chi tiết qua mapper không lỗi; id duy nhất; người bị đình chỉ có hạn, người xóa không có tên', async () => {
    const server = createMockReportsServer({ now: () => NOW })
    for (const group of ['open', 'closed']) {
      const list = (await get(server, `/admin/reports?status=${group}&pageSize=100`)) as UserReportListDto
      const page = toUserReportPage(list)
      expect(new Set(page.items.map((r) => r.reportId)).size).toBe(page.items.length)
      for (const r of page.items) {
        if (r.target.status === 'deleted') expect([r.target.fullName, r.target.username]).toEqual([null, null])
        else expect(r.target.fullName).toBeTruthy()
        const detail = (await get(server, `/admin/reports/${r.reportId}`)) as UserReportDto
        expect(toUserReport(detail).reportId).toBe(r.reportId)
        // Report đã đóng bằng đình chỉ có hành động; đang mở thì không.
        expect(r.action !== null).toBe(r.status === 'actioned')
      }
    }
    const app = toAppReportPage((await get(server, '/admin/app-reports?status=open')) as AppReportListDto)
    expect(app.items.every((a) => a.message.length > 0 && a.context.screen.length > 0)).toBe(true)
    // Báo lỗi đã đóng không còn ảnh (DI-7).
    const closed = toAppReportPage((await get(server, '/admin/app-reports?status=closed')) as AppReportListDto)
    expect(closed.items.every((a) => a.screenshot === null && a.screenshotRemoved)).toBe(true)
  })
})
