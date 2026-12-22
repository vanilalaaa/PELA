import { toActivityEntry } from '@/core/application/adminActivity'
import { toLevelBars } from '../application/dashboardStats'
import type { AppRating, DashboardData, DashboardRange, RatingRange, RatingsPage } from '../application/types'
import type { DashboardDto, RatingsDto } from './pendingContracts'

const RANGES: readonly DashboardRange[] = ['week', 'month', 'year']

/** DTO → domain. Phần so sánh kỳ trước chỉ có khi server trả (API-71); không có thì null để giao diện ẩn hẳn. */
export function toDashboard(dto: DashboardDto): DashboardData {
  const { bars, unassigned } = toLevelBars(dto.learnersByLevel ?? {})
  const previous = dto.previous
  return {
    range: (RANGES as readonly string[]).includes(dto.range) ? (dto.range as DashboardRange) : 'week',
    from: dto.from,
    to: dto.to,
    totalLearners: dto.totalLearners,
    lessonsCompleted: dto.lessonsCompleted,
    averageRating: dto.ratingCount > 0 ? dto.averageRating : null,
    ratingCount: dto.ratingCount,
    newLearners: dto.newLearners,
    newLearnerSeries: dto.newLearnerSeries.map((p) => ({ period: p.period, count: p.count })),
    learnersByLevel: bars,
    unassignedLearners: unassigned,
    recentActivity: dto.recentActivity.map(toActivityEntry),
    pendingAuthSync: dto.pendingAuthSync,
    previous: previous
      ? {
          newLearners: previous.newLearners,
          newLearnerSeries: previous.newLearnerSeries.map((p) => ({ period: p.period, count: p.count })),
          totalLearners: previous.totalLearners ?? null,
          lessonsCompleted: previous.lessonsCompleted ?? null,
        }
      : null,
  }
}

/** `range` là kỳ đã gửi server (response không nhắc lại kỳ), để giao diện ghép nhãn của `trend` đúng kỳ. */
export function toRatingsPage(dto: RatingsDto, range: RatingRange): RatingsPage {
  const d = dto.summary.distribution ?? {}
  const items: AppRating[] = dto.items.map((i) => ({
    ratingId: i.ratingId,
    userId: i.userId,
    reviewer: i.reviewer === undefined ? undefined : i.reviewer === null ? null : { fullName: i.reviewer.fullName ?? '', avatarUrl: i.reviewer.avatarUrl ?? null },
    stars: i.stars,
    comment: i.comment?.trim() ? i.comment : null,
    appVersion: i.appVersion ?? null,
    createdAt: i.createdAt,
  }))
  return {
    range,
    summary: {
      average: dto.summary.count > 0 ? dto.summary.average : null,
      count: dto.summary.count,
      distribution: { 1: d['1'] ?? 0, 2: d['2'] ?? 0, 3: d['3'] ?? 0, 4: d['4'] ?? 0, 5: d['5'] ?? 0 },
    },
    trend: dto.trend.map((p) => ({ period: p.period, average: p.average ?? null, count: p.count })),
    items,
    total: dto.total,
  }
}
