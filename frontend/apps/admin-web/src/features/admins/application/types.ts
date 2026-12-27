import type { ActivityEntry } from '@/core/application/adminActivity'

/** Một Admin trong danh bạ (schema `AdminUserRow`). R1.0 chỉ có một vai trò Admin phẳng (UC-17) nên không có trường vai trò. */
export interface AdminAccount {
  userId: string
  fullName: string
  email: string | null
  username: string | null
  avatarUrl: string | null
  /** `status` của server, giữ nguyên (không suy từ ngày). */
  status: 'active' | 'suspended' | 'pending_deletion' | 'deleted'
  /** Ngày tham gia (`createdAt`). */
  joinedAt: string
}

export interface AdminListQuery {
  q: string
}

export const ADMIN_SORT_FIELDS = ['fullName', 'joinedAt'] as const
export type AdminSortField = (typeof ADMIN_SORT_FIELDS)[number]

/** Hồ sơ chỉ xem của một Admin: thông tin, ≤ 20 thao tác gần nhất, số thao tác trong 30 ngày (UC-17 bước 2). */
export interface AdminDetail {
  admin: AdminAccount
  recentActions: ActivityEntry[]
  /** null khi không đếm được (lỗi riêng của lần đếm không làm hỏng cả hộp hồ sơ). */
  actions30d: number | null
}
