import type { ActivityPage, ActivityQuery, AdminOption } from './types'

/**
 * Nhật ký thao tác Admin (UC-30, BR-35): `GET /admin/activity-log` và danh sách Admin cho ô lọc `GET /admin/admins`
 * (đều có trong openapi). Chỉ đọc; lỗi là `ApiRequestError` (403 `ADMIN_REQUIRED`, 422 khoảng ngày sai).
 */
export interface ActivityLogPort {
  list(query: ActivityQuery): Promise<ActivityPage>
  admins(): Promise<AdminOption[]>
}
