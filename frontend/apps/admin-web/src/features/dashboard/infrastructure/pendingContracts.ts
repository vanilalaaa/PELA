import type { PelaClient, operations } from '@pela/api-contract'

/**
 * Phần TẠM của Dashboard và Đánh giá app: các trường và tham số chưa có trong `docs/api/openapi.yaml`.
 * Hai endpoint `GET /admin/dashboard` và `GET /admin/app-ratings` đã có trong openapi (Bảng 6.13); file này chỉ mở rộng
 * hình dạng của chúng theo API-71 và API-72 ở docs/api-requests.md. Khi Văn thêm vào openapi: xóa file này, chạy
 * `pnpm gen:api` và đổi import sang kiểu sinh.
 */

type DashboardDtoBase = operations['getAdminDashboard']['responses'][200]['content']['application/json']
type RatingsDtoBase = operations['listAppRatings']['responses'][200]['content']['application/json']

/** Số liệu kỳ liền trước (// PENDING API-71). */
export interface DashboardPreviousDto {
  newLearners: number
  newLearnerSeries: { period: string; count: number }[]
  totalLearners?: number | null
  lessonsCompleted?: number | null
}

/** `GET /admin/dashboard` cộng `previous` (// PENDING API-71); không có thì giao diện ẩn phần so sánh. */
export type DashboardDto = DashboardDtoBase & { previous?: DashboardPreviousDto | null }

/** Người đánh giá (// PENDING API-72); null khi tài khoản đã xóa. */
export interface RatingReviewerDto {
  userId: string
  fullName: string | null
  avatarUrl: string | null
}

export type RatingItemDto = RatingsDtoBase['items'][number] & { reviewer?: RatingReviewerDto | null }
export type RatingsDto = Omit<RatingsDtoBase, 'items'> & { items: RatingItemDto[] }

/** Tham số `GET /admin/app-ratings` cộng `stars` và `range=week` (// PENDING API-72). */
export interface RatingsQueryDto {
  range?: 'week' | 'month' | 'year'
  stars?: number
  page?: number
  limit?: number
}

/** Client nhìn hai endpoint qua hình dạng tạm ở trên. */
export interface PendingDashboardClient {
  GET(path: '/admin/dashboard', init: { params: { query: { range: 'week' | 'month' | 'year' } } }): Promise<{ data?: DashboardDto; error?: unknown; response: Response }>
  GET(path: '/admin/app-ratings', init: { params: { query: RatingsQueryDto } }): Promise<{ data?: RatingsDto; error?: unknown; response: Response }>
}

export const pending = (client: PelaClient): PendingDashboardClient => client as unknown as PendingDashboardClient
