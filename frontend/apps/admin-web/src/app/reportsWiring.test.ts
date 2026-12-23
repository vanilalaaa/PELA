// @vitest-environment node
import { createPelaClient } from '@pela/api-contract'
import { describe, expect, it, vi } from 'vitest'
import { createLearnersUseCases } from '@/features/learners/application/learnersUseCases'
import { createMockLearners } from '@/features/learners/infrastructure/mock/createMockLearners'
import { seedId } from '@/features/learners/infrastructure/mock/mockLearnersStore'
import { createMockReports } from '@/features/reports/infrastructure/mock/createMockReports'
import { wireReports } from './reportsWiring'

const NOW = Date.parse('2026-12-03T05:00:00Z')
const query = { group: 'open', reason: null, from: null, to: null, sort: null, page: 1, pageSize: 100 } as const

describe('wireReports', () => {
  it('mock hoàn toàn: dùng server giả và có bỏ qua hàng loạt', async () => {
    const listUser = vi.fn(async () => ({ items: [], total: 0, counts: { open: 0, closed: 0 } }))
    const loadMock = vi.fn(async () => ({ reports: { listUser } }) as never)
    const uc = await wireReports({ client: null, loadMock })
    expect(uc.bulkIgnoreEnabled).toBe(true)
    await uc.listUser(query)
    expect(loadMock).toHaveBeenCalledTimes(1)
    expect(listUser).toHaveBeenCalledTimes(1)
  })

  it('build không có mock mà không có client → lỗi rõ ràng, không im lặng', async () => {
    await expect(wireReports({ client: null })).rejects.toThrow()
  })

  it('mock nối vào Tài khoản: đình chỉ ở Report thì người học bị đình chỉ ở trang Tài khoản; người bị report đã bị đình chỉ ở Tài khoản thì Report báo 409', async () => {
    const mockLearners = createMockLearners({ now: () => NOW })
    const learners = createLearnersUseCases(mockLearners.learners)
    const uc = await wireReports({ client: null, accounts: mockLearners.accounts, loadMock: async (directory) => createMockReports({ now: () => NOW, directory }) })
    // Tên lấy từ mock Tài khoản (học viên seed Khoa Demo đang bị đình chỉ), không phải từ fixture Report.
    const open = await uc.listUser(query)
    const khoa = open.items.find((r) => r.target.userId === seedId(8))!
    expect([khoa.target.fullName, khoa.target.status]).toEqual(['Khoa Demo', 'suspended'])
    const target = open.items.find((r) => r.target.status === 'active')!
    expect((await learners.get(target.target.userId)).status).toBe('active')
    const out = await uc.ban(target, { days: 7, reason: 'Vi phạm' })
    expect(out.closedReports).toBeGreaterThan(0)
    const after = await learners.get(target.target.userId)
    expect([after.status, after.suspendReason]).toEqual(['suspended', 'Vi phạm'])
    // Admin khác đình chỉ người này ở trang Tài khoản trước khi báo cáo được xử lý → 409 và trạng thái mới.
    const another = (await uc.listUser(query)).items.find((r) => r.target.status === 'active')!
    await learners.suspend([await learners.get(another.target.userId)], { days: null, reason: 'x' })
    await expect(uc.ban(another, { days: 7, reason: 'y' })).rejects.toMatchObject({ status: 409, code: 'ACCOUNT_ALREADY_SUSPENDED' })
    expect((await uc.getUser(another.reportId)).target.status).toBe('suspended')
  })

  it('API: mọi lời gọi đi qua client thật với đúng đường dẫn và tham số openapi; có bỏ qua hàng loạt (API-33)', async () => {
    const calls: string[] = []
    const fetchFn = vi.fn(async (req: Request) => {
      calls.push(`${req.method} ${new URL(req.url).pathname}${new URL(req.url).search}`)
      return new Response(JSON.stringify({ items: [], page: 1, limit: 20, total: 0, counts: { open: 0, closed: 0 } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    })
    const client = createPelaClient('https://api.example.test/v1', [], { fetch: fetchFn })
    const loadMock = vi.fn()
    const uc = await wireReports({ client, loadMock })
    expect(uc.bulkIgnoreEnabled).toBe(true)
    await uc.listUser({ ...query, group: 'closed', reason: 'spam', from: '2026-12-01', to: '2026-12-03', sort: { field: 'createdAt', dir: 'desc' } })
    await uc.listApp({ group: 'open', category: 'bug', source: 'shake', from: null, to: null, sort: null, page: 2, pageSize: 20 })
    expect(loadMock).not.toHaveBeenCalled()
    const u1 = new URL(`https://x${calls[0]!.split(' ')[1]}`)
    expect(calls[0]!.startsWith('GET ')).toBe(true)
    expect(u1.pathname).toBe('/v1/admin/reports')
    expect(Object.fromEntries(u1.searchParams)).toEqual({ status: 'closed', reason: 'spam', from: '2026-12-01', to: '2026-12-03', sort: 'createdAt:desc', include: 'counts', page: '1', limit: '100' })
    const u2 = new URL(`https://x${calls[1]!.split(' ')[1]}`)
    expect(u2.pathname).toBe('/v1/admin/app-reports')
    expect(Object.fromEntries(u2.searchParams)).toEqual({ status: 'open', category: 'bug', source: 'shake', include: 'counts', page: '2', limit: '20' })
    // API-33 đã có (PR #45): danh sách rỗng hoặc toàn report đã đóng thì không gửi request.
    const before = calls.length
    expect(await uc.ignoreMany([])).toEqual({ done: 0, skipped: 0 })
    expect(calls).toHaveLength(before)
  })
})
