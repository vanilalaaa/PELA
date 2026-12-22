// @vitest-environment node

import { createMemoryTokenStore } from '@pela/api-contract'
import ratings from '@pela/fixtures/mock/app-ratings.json'
import { describe, expect, it, vi } from 'vitest'
import { createServerClock } from '@/core/infrastructure/http/serverClock'
import { createMockApi } from './mockApi'
import { wireDashboard } from './dashboardWiring'

/** Server giả Dashboard và Đánh giá app qua client thật (Bearer) sau khi đăng nhập giả. */
async function setup(scenario: string | null = null) {
  const tokenStore = createMemoryTokenStore()
  await tokenStore.set({ accessToken: 'mock-access:admin@pela.vn:1', refreshToken: 'mock-refresh:admin@pela.vn:1' })
  const mock = createMockApi({ tokenStore, serverClock: createServerClock(), onSessionExpired: vi.fn(), onBlocked: vi.fn(), storage: null, scenario, latencyMs: 0 })
  return { mock, uc: wireDashboard({ client: mock.client, mock: true }), api: wireDashboard({ client: mock.client, mock: false }) }
}

describe('server giả Dashboard', () => {
  it('số người học khớp kho Tài khoản người học (48 = 8 seed + 40 mẫu); cấp độ chỉ tính người đang hoạt động', async () => {
    const { uc, mock } = await setup()
    const d = await uc.dashboard.get('week')
    const all = Object.keys(mock.learnerStore.data.learners).filter((id) => !mock.learnerStore.data.adminIds.includes(id))
    expect(d.totalLearners).toBe(all.length)
    expect(d.totalLearners).toBe(48)
    const active = all.filter((id) => mock.learnerStore.data.learners[id]!.dto.status === 'active').length
    expect(d.learnersByLevel.reduce((s, b) => s + b.count, 0) + d.unassignedLearners).toBe(active)
  })
  it('chuỗi theo kỳ: 7 ngày, 30 ngày, 12 tháng; tổng chuỗi = newLearners; kỳ trước cùng số điểm (PENDING API-71)', async () => {
    const { uc } = await setup()
    for (const [range, n] of [['week', 7], ['month', 30], ['year', 12]] as const) {
      const d = await uc.dashboard.get(range)
      expect(d.newLearnerSeries).toHaveLength(n)
      expect(d.newLearnerSeries.reduce((s, p) => s + p.count, 0)).toBe(d.newLearners)
      expect(d.previous!.newLearnerSeries).toHaveLength(n)
    }
  })
  it('giá trị xác định: hai lần gọi cho cùng kết quả', async () => {
    const a = await (await setup()).uc.dashboard.get('month')
    const b = await (await setup()).uc.dashboard.get('month')
    expect({ ...a, recentActivity: [] }).toEqual({ ...b, recentActivity: [] })
  })
  it('thao tác gần đây: 10 dòng mới nhất của nhật ký giả (id có ở Nhật ký)', async () => {
    const { uc, mock } = await setup()
    const d = await uc.dashboard.get('week')
    expect(d.recentActivity).toHaveLength(10)
    expect(d.recentActivity.map((e) => e.logId)).toEqual(mock.directory.recentActivity(10).map((e) => e.logId))
  })
  it('điểm đánh giá: trung bình 1 chữ số và số lượt khớp fixture', async () => {
    const d = await (await setup()).uc.dashboard.get('week')
    expect(d.ratingCount).toBe(ratings.seed.length + ratings.sample.length)
    expect(d.averageRating).toBeCloseTo(Math.round(([...ratings.seed, ...ratings.sample].reduce((s, r) => s + r.stars, 0) / d.ratingCount) * 10) / 10)
  })
  it('kịch bản: empty → toàn 0, chưa có đánh giá; authsync → cảnh báo; error 500; forbidden 403', async () => {
    const e = await (await setup('empty')).uc.dashboard.get('week')
    expect([e.totalLearners, e.newLearners, e.ratingCount, e.averageRating, e.recentActivity.length]).toEqual([0, 0, 0, null, 0])
    expect((await (await setup('authsync')).uc.dashboard.get('week')).pendingAuthSync).toBe(2)
    await expect((await setup('error')).uc.dashboard.get('week')).rejects.toMatchObject({ status: 500 })
    await expect((await setup('forbidden')).uc.dashboard.get('week')).rejects.toMatchObject({ status: 403, code: 'ADMIN_REQUIRED' })
  })
})

describe('server giả Đánh giá app', () => {
  it('mới nhất trước, phân trang theo tổng; bình luận chỉ có ở 1–3 sao (UC-28)', async () => {
    const { uc } = await setup()
    const p1 = await uc.appRatings.list({ range: 'month', stars: null, page: 1, pageSize: 20 })
    expect(p1.total).toBe(45)
    expect(p1.items).toHaveLength(20)
    const times = p1.items.map((i) => Date.parse(i.createdAt))
    expect([...times].sort((a, b) => b - a)).toEqual(times)
    const all = [...p1.items, ...(await uc.appRatings.list({ range: 'month', stars: null, page: 2, pageSize: 20 })).items, ...(await uc.appRatings.list({ range: 'month', stars: null, page: 3, pageSize: 20 })).items]
    for (const r of all) if (r.stars >= 4) expect(r.comment).toBeNull()
    expect(all.some((r) => r.stars <= 3 && r.comment)).toBe(true)
  })
  it('lọc số sao và người đánh giá có tên (PENDING API-72); kỳ: tháng 12 tuần, năm 12 tháng, tuần 7 ngày', async () => {
    const { uc } = await setup()
    const three = await uc.appRatings.list({ range: 'month', stars: 3, page: 1, pageSize: 50 })
    expect(three.items.every((i) => i.stars === 3)).toBe(true)
    expect(three.items[0]!.reviewer?.fullName).toBeTruthy()
    expect((await uc.appRatings.list({ range: 'month', stars: null, page: 1, pageSize: 5 })).trend).toHaveLength(12)
    expect((await uc.appRatings.list({ range: 'year', stars: null, page: 1, pageSize: 5 })).trend).toHaveLength(12)
    expect((await uc.appRatings.list({ range: 'week', stars: null, page: 1, pageSize: 5 })).trend).toHaveLength(7)
  })
  it('chế độ API (chưa có API-72): không gửi lọc số sao, kỳ tuần đổi về tháng', async () => {
    const { api } = await setup()
    const p = await api.appRatings.list({ range: 'week', stars: 3, page: 1, pageSize: 50 })
    expect(p.trend).toHaveLength(12)
    expect(p.items.some((i) => i.stars !== 3)).toBe(true)
    expect(api.appRatings.capabilities).toEqual({ starsFilter: false, weekRange: false, reviewer: false })
  })
  it('phân bố khớp tổng; empty → không có đánh giá', async () => {
    const p = await (await setup()).uc.appRatings.list({ range: 'month', stars: null, page: 1, pageSize: 1 })
    expect(Object.values(p.summary.distribution).reduce((a, b) => a + b, 0)).toBe(p.summary.count)
    const e = await (await setup('empty')).uc.appRatings.list({ range: 'month', stars: null, page: 1, pageSize: 20 })
    expect([e.total, e.summary.count, e.summary.average]).toEqual([0, 0, null])
  })
})
