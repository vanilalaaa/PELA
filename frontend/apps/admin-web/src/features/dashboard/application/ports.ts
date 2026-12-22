import type { DashboardData, DashboardRange, RatingsPage, RatingsQuery } from './types'

/** Dashboard (UC-20): `GET /admin/dashboard?range=` (openapi; phần so sánh kỳ trước là API-71). */
export interface DashboardPort {
  get(range: DashboardRange): Promise<DashboardData>
}

/** Đánh giá app (UC-20 A1): `GET /admin/app-ratings` (openapi; lọc số sao, kỳ tuần, người đánh giá là API-72). */
export interface AppRatingsPort {
  list(query: RatingsQuery): Promise<RatingsPage>
}
