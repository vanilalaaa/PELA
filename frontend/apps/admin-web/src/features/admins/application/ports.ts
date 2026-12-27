import type { ActivityEntry } from '@/core/application/adminActivity'
import type { AdminAccount, AdminListQuery } from './types'

/**
 * Danh bạ Admin (UC-17): `GET /admin/admins`, `GET /admin/admins/{id}` và đếm thao tác bằng `GET /admin/activity-log`
 * (đều có trong openapi). Chỉ xem: không có thao tác sửa Admin khác (UC-17 E1).
 */
export interface AdminsPort {
  list(query: AdminListQuery): Promise<AdminAccount[]>
  get(adminId: string): Promise<{ admin: AdminAccount; recentActions: ActivityEntry[] }>
  /** Số thao tác của một Admin từ ngày `from` (yyyy-mm-dd, giờ Việt Nam) đến nay: đọc `total` của nhật ký với `limit=1`. */
  countActions(adminId: string, from: string): Promise<number>
}
