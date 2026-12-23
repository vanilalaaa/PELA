import { ApiRequestError } from '@pela/api-contract'
import { describe, expect, it } from 'vitest'
import type { UserReportQuery, AppReportQuery } from '../../application/types'
import { createMockReports } from './createMockReports'
import { createMockReportsServer } from './mockReportsServer'
import { appReportId, refId, userReportId } from './mockReportsStore'

const NOW = Date.parse('2026-12-03T05:00:00Z') // 12:00 ngày 03/12/2026 giờ Việt Nam
const uq = (patch: Partial<UserReportQuery> = {}): UserReportQuery => ({ group: 'open', reason: null, from: null, to: null, sort: null, page: 1, pageSize: 100, ...patch })
const aq = (patch: Partial<AppReportQuery> = {}): AppReportQuery => ({ group: 'open', category: null, source: null, from: null, to: null, sort: null, page: 1, pageSize: 100, ...patch })
const make = () => createMockReports({ now: () => NOW }).reports
const reject = async (p: Promise<unknown>) => (await p.then(() => null, (e: unknown) => e)) as ApiRequestError

describe('mock Report người dùng: danh sách', () => {
  it('Chưa xử lý: 14 report, mới nhất lên đầu, kèm tổng mỗi nhóm không phụ thuộc bộ lọc', async () => {
    const page = await make().listUser(uq())
    expect(page.total).toBe(14)
    expect(page.counts).toEqual({ open: 14, closed: 12 })
    const times = page.items.map((r) => Date.parse(r.createdAt))
    expect(times).toEqual([...times].sort((a, b) => b - a))
    expect(page.items.every((r) => r.status === 'open')).toBe(true)
    const asc = await make().listUser(uq({ sort: { field: 'createdAt', dir: 'asc' } }))
    expect(asc.items[0]!.reportId).toBe(page.items.at(-1)!.reportId)
  })

  it('sắp xếp ngoài enum openapi (createdAt:asc|desc) → 422 VALIDATION_FAILED', async () => {
    // Gọi thẳng server giả: repository đã lọc trường theo enum trước khi gửi.
    const server = createMockReportsServer({ now: () => NOW })
    for (const field of ['reason', 'reportedName']) {
      const res = await server.fetch(new Request(`http://mock.pela.local/v1/admin/reports?status=open&sort=${field}:asc`))
      expect(res.status, field).toBe(422)
      expect((await res.json()).error).toMatchObject({ code: 'VALIDATION_FAILED', details: [{ field: 'sort', code: 'INVALID' }] })
    }
  })

  it('Đã xử lý: có kết quả (đình chỉ N ngày, vĩnh viễn, bỏ qua) và report về tài khoản đã xóa', async () => {
    const page = await make().listUser(uq({ group: 'closed' }))
    expect(page.total).toBe(12)
    expect(page.items.every((r) => r.status !== 'open')).toBe(true)
    expect(page.items.filter((r) => r.action === 'ban_temporary').map((r) => r.banDays ?? 0).sort((a, b) => a - b)).toEqual([7, 14, 30])
    expect(page.items.filter((r) => r.action === 'ban_permanent')).toHaveLength(1)
    const deleted = page.items.find((r) => r.target.status === 'deleted')!
    expect([deleted.target.fullName, deleted.target.username, deleted.status]).toEqual([null, null, 'dismissed'])
  })

  it('đếm report đang mở về cùng một người; người bị đình chỉ hoặc chờ xóa hiện đúng trạng thái hiện tại', async () => {
    const { items } = await make().listUser(uq())
    const about = items.filter((r) => r.target.userId === refId('sample:7'))
    expect(about).toHaveLength(3)
    expect(about.every((r) => r.openReportsAboutTarget === 3)).toBe(true)
    const khoa = items.find((r) => r.target.userId === refId('seed:8'))!
    expect([khoa.target.status, khoa.target.fullName]).toEqual(['suspended', 'Khoa Demo'])
    expect(khoa.target.suspendedUntil).toBe(new Date(NOW + 6 * 86_400_000).toISOString())
    expect(items.find((r) => r.target.userId === refId('sample:18'))!.target.status).toBe('pending_deletion')
    expect(items.find((r) => r.target.userId === refId('sample:12'))!.target.suspendedUntil).toBeNull()
  })

  it('lọc theo lý do và khoảng ngày (nửa mở, giờ Việt Nam)', async () => {
    const reports = make()
    const spam = await reports.listUser(uq({ reason: 'spam' }))
    expect(spam.items.length).toBeGreaterThan(0)
    expect(spam.items.every((r) => r.reason === 'spam')).toBe(true)
    const today = await reports.listUser(uq({ from: '2026-12-03', to: '2026-12-03' }))
    expect(today.total).toBe(2)
    expect((await reports.listUser(uq({ from: '2026-12-04' }))).total).toBe(0)
  })

  it('phân trang theo server', async () => {
    const p2 = await make().listUser(uq({ page: 2, pageSize: 10 }))
    expect(p2.items).toHaveLength(4)
    expect(p2.total).toBe(14)
  })

  it('chi tiết: 404 REPORT_NOT_FOUND khi không có', async () => {
    const reports = make()
    expect((await reports.getUser(userReportId(1))).reportId).toBe(userReportId(1))
    const e = await reject(reports.getUser('khong-co'))
    expect([e.status, e.code]).toEqual([404, 'REPORT_NOT_FOUND'])
  })
})

describe('mock Report người dùng: đình chỉ và bỏ qua', () => {
  it('đình chỉ đóng cả mọi report đang mở về người này và đình chỉ tài khoản', async () => {
    const reports = make()
    const out = await reports.ban(userReportId(1), { days: 7, reason: 'Spam lặp lại' })
    expect(out.closedReports).toBe(3)
    expect(out.suspendedUntil).toBe(new Date(NOW + 7 * 86_400_000).toISOString())
    const one = await reports.getUser(userReportId(1))
    expect([one.status, one.action, one.banDays, one.target.status]).toEqual(['actioned', 'ban_temporary', 7, 'suspended'])
    expect(one.target.suspendedUntil).toBe(new Date(NOW + 7 * 86_400_000).toISOString())
    for (const k of [2, 3]) expect((await reports.getUser(userReportId(k))).status).toBe('actioned')
    expect((await reports.listUser(uq())).counts).toEqual({ open: 11, closed: 15 })
  })

  it('đình chỉ vĩnh viễn ghi ban_permanent; report đã đóng thì 409 REPORT_ALREADY_CLOSED', async () => {
    const reports = make()
    await reports.ban(userReportId(4), { days: null, reason: 'Giả mạo' })
    const r = await reports.getUser(userReportId(4))
    expect([r.action, r.banDays]).toEqual(['ban_permanent', null])
    const e = await reject(reports.ban(userReportId(4), { days: 7, reason: 'x' }))
    expect([e.status, e.code]).toEqual([409, 'REPORT_ALREADY_CLOSED'])
  })

  it('người bị report vừa bị đình chỉ (Admin khác) → 409 ACCOUNT_ALREADY_SUSPENDED; đang chờ xóa → 409 ACCOUNT_PENDING_DELETION', async () => {
    const reports = make()
    const suspended = await reject(reports.ban(userReportId(5), { days: 7, reason: 'x' }))
    expect([suspended.status, suspended.code]).toEqual([409, 'ACCOUNT_ALREADY_SUSPENDED'])
    const pendingDel = await reject(reports.ban(userReportId(6), { days: 7, reason: 'x' }))
    expect([pendingDel.status, pendingDel.code]).toEqual([409, 'ACCOUNT_PENDING_DELETION'])
    expect((await reports.getUser(userReportId(5))).status).toBe('open')
  })

  it('kiểm tra lý do và số ngày: 422', async () => {
    const reports = make()
    for (const body of [{ days: 7, reason: '   ' }, { days: 7, reason: 'x'.repeat(256) }, { days: 0, reason: 'x' }, { days: 1.5, reason: 'x' }]) {
      const e = await reject(reports.ban(userReportId(1), body))
      expect([e.status, e.code]).toEqual([422, 'VALIDATION_FAILED'])
    }
    expect((await reports.getUser(userReportId(1))).status).toBe('open')
  })

  it('bỏ qua: đóng report; bỏ qua lại → 409; hàng loạt chỉ đóng report còn mở', async () => {
    const reports = make()
    await reports.ignore(userReportId(5))
    expect((await reports.getUser(userReportId(5))).status).toBe('dismissed')
    const e = await reject(reports.ignore(userReportId(5)))
    expect([e.status, e.code]).toEqual([409, 'REPORT_ALREADY_CLOSED'])
    expect(await reports.ignoreMany([userReportId(6), userReportId(7), userReportId(5), 'khong-co'])).toEqual({ succeeded: 2, skipped: 2 })
    expect((await reports.listUser(uq())).total).toBe(11)
  })
})

describe('mock Báo lỗi ứng dụng', () => {
  it('danh sách: 6 chưa xử lý, 5 đã xử lý; lọc loại và nguồn; mới nhất lên đầu', async () => {
    const reports = make()
    const open = await reports.listApp(aq())
    expect([open.total, open.counts]).toEqual([6, { open: 6, closed: 5 }])
    const times = open.items.map((r) => Date.parse(r.createdAt))
    expect(times).toEqual([...times].sort((a, b) => b - a))
    expect((await reports.listApp(aq({ category: 'bug' }))).items.every((r) => r.category === 'bug')).toBe(true)
    expect((await reports.listApp(aq({ source: 'shake' }))).items.every((r) => r.source === 'shake')).toBe(true)
    expect((await reports.listApp(aq({ group: 'closed' }))).total).toBe(5)
  })

  it('chi tiết đủ ngữ cảnh, câu hỏi liên quan, ảnh chụp; người gửi đã xóa thì reporter null', async () => {
    const reports = make()
    const a = await reports.getApp(appReportId(1))
    expect(a.context).toMatchObject({ screen: expect.any(String), appVersion: '1.4.2', platform: 'Android' })
    expect(a.related?.kind).toBe('clip')
    expect(a.screenshot?.url.startsWith('data:image/svg+xml')).toBe(true)
    expect(a.reporter?.fullName).toBeTruthy()
    expect((await reports.getApp(appReportId(4))).reporter).toBeNull()
  })

  it('Xử lý xong ghi chú và xóa ảnh chụp (DI-7); Bỏ qua cũng xóa ảnh; đóng lại → 409', async () => {
    const reports = make()
    await reports.resolveApp(appReportId(1), 'Đã sửa')
    const a = await reports.getApp(appReportId(1))
    expect([a.status, a.resolutionNote, a.screenshot]).toEqual(['resolved', 'Đã sửa', null])
    await reports.dismissApp(appReportId(4))
    const b = await reports.getApp(appReportId(4))
    expect([b.status, b.resolutionNote, b.screenshot]).toEqual(['dismissed', null, null])
    const e = await reject(reports.resolveApp(appReportId(1), null))
    expect([e.status, e.code]).toEqual([409, 'REPORT_ALREADY_CLOSED'])
    const long = await reject(reports.resolveApp(appReportId(2), 'x'.repeat(501)))
    expect([long.status, long.code]).toEqual([422, 'VALIDATION_FAILED'])
    const missing = await reject(reports.getApp('khong-co'))
    expect(missing.status).toBe(404)
  })
})

describe('mock Report: nối danh bạ ngoài', () => {
  it('tên và trạng thái lấy từ danh bạ được truyền vào; đình chỉ gọi vào danh bạ', async () => {
    const calls: string[] = []
    const reports = createMockReports({
      now: () => NOW,
      directory: {
        lookup: async (id) => (id === refId('sample:9') ? { userId: id, fullName: 'Tên Từ Danh Bạ', username: 'u9', avatarUrl: null, status: 'active', suspendedUntil: null } : null),
        suspend: async (id, spec) => {
          calls.push(`${id}:${spec.days}`)
          return 'ok'
        },
      },
    }).reports
    // Chỉ sample:9 còn tồn tại trong danh bạ: mọi report khác có người bị report không còn → tự đóng (UC-29 E1).
    const page = await reports.listUser(uq())
    expect(page.items.map((r) => r.target.fullName)).toEqual(['Tên Từ Danh Bạ'])
    const out = await reports.ban(page.items[0]!.reportId, { days: 30, reason: 'x' })
    expect(out.closedReports).toBe(1)
    expect(calls).toEqual([`${refId('sample:9')}:30`])
  })
})

describe('mock Report: kịch bản (?mockScenario=)', () => {
  const q = { group: 'open' as const, reason: null, from: null, to: null, sort: null, page: 1, pageSize: 20 }
  it('empty: hai danh sách rỗng, số trên tab 0; error: 500; forbidden: 403 ADMIN_REQUIRED', async () => {
    const empty = createMockReports({ now: () => NOW, scenario: 'empty' }).reports
    expect(await empty.listUser(q)).toMatchObject({ total: 0, items: [], counts: { open: 0, closed: 0 } })
    expect((await empty.listApp({ ...q, category: null, source: null })).total).toBe(0)
    const err = await reject(createMockReports({ now: () => NOW, scenario: 'error' }).reports.listUser(q))
    expect([err.status, err.code]).toEqual([500, 'INTERNAL_ERROR'])
    const forbidden = await reject(createMockReports({ now: () => NOW, scenario: 'forbidden' }).reports.listUser(q))
    expect([forbidden.status, forbidden.code]).toEqual([403, 'ADMIN_REQUIRED'])
  })
})
