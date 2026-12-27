import type { operations } from '@pela/api-contract'

/** `GET /admin/dashboard` theo openapi (gồm `previous`, API-71). */
export type DashboardDto = operations['getAdminDashboard']['responses'][200]['content']['application/json']
/** `GET /admin/app-ratings` theo openapi (gồm `stars`, `range=week`, `reviewer`, API-72). */
export type RatingsDto = operations['listAppRatings']['responses'][200]['content']['application/json']
export type RatingItemDto = RatingsDto['items'][number]
