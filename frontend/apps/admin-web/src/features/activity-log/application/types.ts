import type { ActivityEntry } from '@/core/application/adminActivity'

/** Truy vấn Nhật ký (UC-30 bước 2): lọc theo Admin, loại hành động, khoảng ngày (yyyy-mm-dd theo giờ Việt Nam, gồm cả hai đầu). */
export interface ActivityQuery {
  adminId: string | null
  /** Danh sách `actionType` cần lấy; null = mọi loại. Một phần tử khi server chỉ lọc được một loại (API-69). */
  actionTypes: string[] | null
  from: string | null
  to: string | null
  page: number
  pageSize: number
}

export interface ActivityPage {
  items: ActivityEntry[]
  total: number
}

/** Một Admin trong ô chọn bộ lọc. */
export interface AdminOption {
  adminId: string
  fullName: string
  email: string | null
}

/** Việc server hỗ trợ: lọc cả nhóm hành động chỉ có ở mock tới khi có API-69. */
export interface ActivityCapabilities {
  actionGroupFilter: boolean
}
