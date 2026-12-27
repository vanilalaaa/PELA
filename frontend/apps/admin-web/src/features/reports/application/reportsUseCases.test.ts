import { describe, expect, it, vi } from 'vitest'
import type { ReportsPort } from './ports'
import { createReportsUseCases } from './reportsUseCases'
import type { AppReport, TargetStatus, UserReport, UserReportQuery } from './types'

const report = (id: string, status: UserReport['status'] = 'open', target: TargetStatus = 'active'): UserReport => ({
  reportId: id,
  createdAt: '2026-12-01T00:00:00+07:00',
  reason: 'spam',
  note: null,
  status,
  reporter: { userId: 'a', fullName: 'A', avatarUrl: null },
  target: { userId: 'b', fullName: 'B', avatarUrl: null, username: null, status: target, suspendedUntil: null },
  openReportsAboutTarget: 1,
  action: null,
  banDays: null,
  resolvedAt: null,
})
const app = (status: AppReport['status']): AppReport => ({
  reportId: 'x',
  createdAt: '2026-12-01T00:00:00+07:00',
  category: 'bug',
  source: 'settings',
  message: 'm',
  status,
  context: { screen: 's', appVersion: '1', platform: 'p', device: 'd', os: 'o' },
  reporter: null,
  related: null,
  screenshot: null,
  resolutionNote: null,
  resolvedAt: null,
})

function make(bulkIgnore = true) {
  const port = {
    ban: vi.fn(async () => ({ suspendedUntil: null, closedReports: 2 })),
    ignore: vi.fn(async () => undefined),
    ignoreMany: vi.fn(async (ids: string[]) => ({ succeeded: ids.length, skipped: 0 })),
    resolveApp: vi.fn(async () => undefined),
    dismissApp: vi.fn(async () => undefined),
  }
  return { port, uc: createReportsUseCases(port as unknown as ReportsPort, { bulkIgnore }) }
}

describe('reportsUseCases', () => {
  it('danh sách report: chỉ gửi sắp xếp theo enum openapi, trường khác bỏ để server dùng mặc định', async () => {
    const listUser = vi.fn(async (_q: UserReportQuery) => ({ items: [], total: 0, counts: null }))
    const uc = createReportsUseCases({ listUser } as unknown as ReportsPort, { bulkIgnore: true })
    const base = { group: 'open', reason: null, from: null, to: null, page: 1, pageSize: 20 } as const
    await uc.listUser({ ...base, sort: { field: 'createdAt', dir: 'asc' } })
    await uc.listUser({ ...base, sort: { field: 'reason', dir: 'asc' } })
    expect(listUser.mock.calls.map(([q]) => q.sort)).toEqual([{ field: 'createdAt', dir: 'asc' }, null])
  })

  it('đình chỉ: chỉ khi report mở và người bị report đang hoạt động, ngược lại không gọi server', async () => {
    const { port, uc } = make()
    await expect(uc.ban(report('r1'), { days: 7, reason: 'x' })).resolves.toEqual({ suspendedUntil: null, closedReports: 2 })
    expect(port.ban).toHaveBeenCalledWith('r1', { days: 7, reason: 'x' })
    await expect(uc.ban(report('r2', 'open', 'suspended'), { days: 7, reason: 'x' })).rejects.toThrow()
    await expect(uc.ban(report('r3', 'actioned'), { days: 7, reason: 'x' })).rejects.toThrow()
    expect(port.ban).toHaveBeenCalledTimes(1)
  })

  it('bỏ qua: report đã đóng bị từ chối ngay ở client', async () => {
    const { port, uc } = make()
    await uc.ignore(report('r1', 'open', 'suspended'))
    expect(port.ignore).toHaveBeenCalledWith('r1')
    await expect(uc.ignore(report('r2', 'dismissed'))).rejects.toThrow()
  })

  it('bỏ qua hàng loạt: chỉ gửi report còn mở, skipped = số chọn − số xử lý', async () => {
    const { port, uc } = make()
    expect(uc.bulkIgnoreEnabled).toBe(true)
    const out = await uc.ignoreMany([report('r1'), report('r2', 'dismissed'), report('r3', 'open', 'pending_deletion'), report('r4', 'actioned')])
    expect(port.ignoreMany).toHaveBeenCalledWith(['r1', 'r3'])
    expect(out).toEqual({ done: 2, skipped: 2 })
    expect(await uc.ignoreMany([report('r5', 'dismissed')])).toEqual({ done: 0, skipped: 1 })
    expect(port.ignoreMany).toHaveBeenCalledTimes(1)
  })

  it('API thật: bỏ qua hàng loạt tắt, không bao giờ gọi server (API-33)', async () => {
    const { port, uc } = make(false)
    expect(uc.bulkIgnoreEnabled).toBe(false)
    await expect(uc.ignoreMany([report('r1')])).rejects.toThrow()
    expect(port.ignoreMany).not.toHaveBeenCalled()
  })

  it('báo lỗi ứng dụng: Xử lý xong cắt khoảng trắng, ghi chú rỗng thành null; report đã đóng bị từ chối', async () => {
    const { port, uc } = make()
    await uc.resolveApp(app('open'), '  đã sửa  ')
    expect(port.resolveApp).toHaveBeenCalledWith('x', 'đã sửa')
    await uc.resolveApp(app('open'), '   ')
    expect(port.resolveApp).toHaveBeenLastCalledWith('x', null)
    await uc.dismissApp(app('open'))
    expect(port.dismissApp).toHaveBeenCalledWith('x')
    await expect(uc.resolveApp(app('resolved'), '')).rejects.toThrow()
    await expect(uc.dismissApp(app('dismissed'))).rejects.toThrow()
  })
})
