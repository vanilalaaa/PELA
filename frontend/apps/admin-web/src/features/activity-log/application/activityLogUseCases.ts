import type { ActivityLogPort } from './ports'
import type { ActivityCapabilities, ActivityPage, ActivityQuery, AdminOption } from './types'

export interface ActivityLogUseCases {
  /** Điều server hỗ trợ; giao diện ẩn cái chưa có (lọc cả nhóm hành động, API-69). */
  capabilities: ActivityCapabilities
  list(query: ActivityQuery): Promise<ActivityPage>
  admins(): Promise<AdminOption[]>
}

export function createActivityLogUseCases(port: ActivityLogPort, capabilities: ActivityCapabilities): ActivityLogUseCases {
  return {
    capabilities,
    list: (query) => port.list(query),
    admins: () => port.admins(),
  }
}
