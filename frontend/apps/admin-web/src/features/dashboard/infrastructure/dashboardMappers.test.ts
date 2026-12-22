import { describe, expect, it } from 'vitest'
import { toDashboard, toRatingsPage } from './dashboardMappers'
import type { DashboardDto, RatingsDto } from './pendingContracts'

const dash: DashboardDto = {
  range: 'week',
  from: '2026-12-16',
  to: '2026-12-22',
  totalLearners: 48,
  lessonsCompleted: 120,
  averageRating: 3,
  ratingCount: 0,
  newLearners: 3,
  newLearnerSeries: [{ period: '2026-12-16', count: 3 }],
  learnersByLevel: { A1: 5, unassigned: 2 },
  recentActivity: [],
  pendingAuthSync: 0,
}

describe('toDashboard', () => {
  it('không có `previous` (chế độ API trước API-71) → null; chưa có đánh giá → điểm trung bình null', () => {
    const d = toDashboard(dash)
    expect(d.previous).toBeNull()
    expect(d.averageRating).toBeNull()
    expect(d.learnersByLevel).toHaveLength(6)
    expect(d.unassignedLearners).toBe(2)
  })
  it('có `previous` thì giữ lại; trường con thiếu thành null', () => {
    const d = toDashboard({ ...dash, ratingCount: 2, previous: { newLearners: 2, newLearnerSeries: [{ period: '2026-12-09', count: 2 }] } })
    expect(d.previous).toEqual({ newLearners: 2, newLearnerSeries: [{ period: '2026-12-09', count: 2 }], totalLearners: null, lessonsCompleted: null })
    expect(d.averageRating).toBe(3)
  })
})

describe('toRatingsPage', () => {
  const base: RatingsDto = {
    summary: { average: 0, count: 0, distribution: {} },
    trend: [{ period: '2026-12-01', average: null, count: 0 }],
    items: [{ ratingId: 'r', userId: 'u', stars: 5, comment: '  ', createdAt: '2026-12-01T00:00:00Z' }],
    page: 1,
    limit: 20,
    total: 1,
  }
  it('không có `reviewer` (trước API-72) → undefined; bình luận rỗng → null; phân bố thiếu → 0', () => {
    const p = toRatingsPage(base, 'month')
    expect(p.range).toBe('month')
    expect(p.items[0]!.reviewer).toBeUndefined()
    expect(p.items[0]!.comment).toBeNull()
    expect(p.summary).toEqual({ average: null, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } })
  })
  it('có `reviewer` thì đổi sang tên và avatar; null là tài khoản đã xóa', () => {
    const p = toRatingsPage({ ...base, items: [{ ...base.items[0]!, reviewer: { userId: 'u', fullName: 'A', avatarUrl: null } }, { ...base.items[0]!, ratingId: 'r2', reviewer: null }] }, 'year')
    expect(p.items[0]!.reviewer).toEqual({ fullName: 'A', avatarUrl: null })
    expect(p.items[1]!.reviewer).toBeNull()
  })
})
