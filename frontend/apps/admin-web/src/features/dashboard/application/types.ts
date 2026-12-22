import type { ActivityEntry } from '@/core/application/adminActivity'

/** Kỳ của Dashboard (UC-20 bước 2): 7 ngày, 30 ngày, 12 tháng gần nhất theo giờ Việt Nam. */
export const DASHBOARD_RANGES = ['week', 'month', 'year'] as const
export type DashboardRange = (typeof DASHBOARD_RANGES)[number]

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
export type CefrLevel = (typeof CEFR_LEVELS)[number]

/** Một điểm của chuỗi theo kỳ: ngày (week/month) hoặc ngày đầu tháng (year), dạng yyyy-mm-dd. */
export interface SeriesPoint {
  period: string
  count: number
}

/** Số liệu kỳ liền trước (API-71, chưa có trong openapi); null khi server chưa trả. */
export interface PreviousPeriod {
  newLearners: number
  newLearnerSeries: SeriesPoint[]
  /** Tổng người học và bài học hoàn thành một tháng trước, để tính "so với tháng trước"; null nếu thiếu. */
  totalLearners: number | null
  lessonsCompleted: number | null
}

export interface DashboardData {
  range: DashboardRange
  from: string
  to: string
  totalLearners: number
  lessonsCompleted: number
  /** null khi chưa có đánh giá (`ratingCount = 0`). */
  averageRating: number | null
  ratingCount: number
  newLearners: number
  newLearnerSeries: SeriesPoint[]
  /** Người học đang hoạt động theo cấp, tại thời điểm xem (không theo kỳ, GAP-119). */
  learnersByLevel: { level: CefrLevel; count: number }[]
  /** Người học chưa xếp cấp (khóa `unassigned`). */
  unassignedLearners: number
  recentActivity: ActivityEntry[]
  pendingAuthSync: number
  previous: PreviousPeriod | null
}

/** Kỳ của biểu đồ "Trung bình theo thời gian" ở Đánh giá app; `week` chỉ có khi server hỗ trợ (API-72). */
export const RATING_RANGES = ['week', 'month', 'year'] as const
export type RatingRange = (typeof RATING_RANGES)[number]

export interface AppRating {
  ratingId: string
  userId: string
  /** Người đánh giá (API-72); undefined khi server chưa trả, null khi tài khoản đã xóa. */
  reviewer: { fullName: string; avatarUrl: string | null } | null | undefined
  stars: number
  comment: string | null
  appVersion: string | null
  createdAt: string
}

export interface RatingTrendPoint {
  period: string
  average: number | null
  count: number
}

export interface RatingsPage {
  /** Kỳ của `trend` (kỳ đã gửi server): nhãn trục và tooltip theo kỳ này, không theo kỳ vừa chọn. */
  range: RatingRange
  summary: { average: number | null; count: number; distribution: Record<1 | 2 | 3 | 4 | 5, number> }
  trend: RatingTrendPoint[]
  items: AppRating[]
  total: number
}

export interface RatingsQuery {
  range: RatingRange
  /** Lọc số sao (API-72); null = tất cả. */
  stars: number | null
  page: number
  pageSize: number
}

/** Điều server hỗ trợ ở Đánh giá app (API-72): ẩn phần chưa có ở chế độ API. */
export interface RatingsCapabilities {
  starsFilter: boolean
  weekRange: boolean
  reviewer: boolean
}
