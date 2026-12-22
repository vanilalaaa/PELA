import type { PelaClient } from '@pela/api-contract'
import { createActivityLogUseCases, type ActivityLogUseCases } from '@/features/activity-log/application/activityLogUseCases'
import { createApiActivityLogRepository } from '@/features/activity-log/infrastructure/ApiActivityLogRepository'
import { createAdminsUseCases, type AdminsUseCases } from '@/features/admins/application/adminsUseCases'
import { createApiAdminsRepository } from '@/features/admins/infrastructure/ApiAdminsRepository'
import type { MockAdminDirectoryServer } from '@/features/admins/infrastructure/mock/mockAdminDirectoryServer'
import { createProfileUseCases, type ProfileUseCases } from '@/features/profile/application/profileUseCases'
import { createApiProfileRepository } from '@/features/profile/infrastructure/ApiProfileRepository'

export interface AdminDirectoryUseCases {
  activityLog: ActivityLogUseCases
  admins: AdminsUseCases
  profile: ProfileUseCases
}

export interface AdminDirectoryWiring {
  /** Client API thật; null khi chạy mock hoàn toàn. */
  client: PelaClient | null
  /** Chỉ có khi build chạy mock (hằng số lúc build, nên bản build thật không chứa mã mock). */
  loadMock?: () => Promise<{ server: MockAdminDirectoryServer; client: PelaClient }>
}

/**
 * Nối nguồn dữ liệu Nhật ký, Danh bạ Admin và Hồ sơ của tôi (UC-30, UC-17). Ba màn dùng chung một client: API thật
 * (`/admin/activity-log`, `/admin/admins`, `/admin/me`, `/account/avatar`) hoặc một server giả duy nhất. Không trộn mock với API thật.
 * Lọc cả nhóm hành động chỉ có ở mock tới khi có API-69.
 */
export async function wireAdminDirectory({ client, loadMock }: AdminDirectoryWiring): Promise<AdminDirectoryUseCases> {
  let api = client
  let groupFilter = false
  if (!api) {
    if (!loadMock) throw new Error('Admin directory mock is not available in this build')
    api = (await loadMock()).client
    groupFilter = true
  }
  return {
    activityLog: createActivityLogUseCases(createApiActivityLogRepository(api), { actionGroupFilter: groupFilter }),
    admins: createAdminsUseCases(createApiAdminsRepository(api)),
    profile: createProfileUseCases(createApiProfileRepository(api)),
  }
}
