import { periodRange } from '@/core/format'
import type { AdminsPort } from './ports'
import type { AdminAccount, AdminDetail, AdminListQuery } from './types'

export interface AdminsUseCases {
  list(query: AdminListQuery): Promise<AdminAccount[]>
  /** Hồ sơ chỉ xem; "Thao tác 30 ngày" lấy riêng, lỗi đếm không làm mất hồ sơ. */
  detail(adminId: string): Promise<AdminDetail>
}

export function createAdminsUseCases(port: AdminsPort, now: () => number = Date.now): AdminsUseCases {
  return {
    list: (query) => port.list(query),
    async detail(adminId) {
      const from = periodRange('month', now()).from
      const [profile, count] = await Promise.all([port.get(adminId), port.countActions(adminId, from).catch(() => null)])
      return { ...profile, actions30d: count }
    },
  }
}
