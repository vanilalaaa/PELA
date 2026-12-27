import type { PelaClient } from '@pela/api-contract'
import { toActivityEntry } from '@/core/application/adminActivity'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { AdminsPort } from '../application/ports'
import { toAdminAccount } from './adminMappers'

/** Danh bạ Admin qua `/admin/admins`, `/admin/admins/{adminId}` và đếm thao tác bằng `/admin/activity-log` (openapi). */
export function createApiAdminsRepository(client: PelaClient): AdminsPort {
  return {
    async list(q) {
      const data = await sendRequired(() => client.GET('/admin/admins', { params: { query: { q: q.q || undefined } } }))
      return data.items.map(toAdminAccount)
    },
    async get(adminId) {
      const data = await sendRequired(() => client.GET('/admin/admins/{adminId}', { params: { path: { adminId } } }))
      return { admin: toAdminAccount(data.admin), recentActions: data.recentActions.map(toActivityEntry) }
    },
    async countActions(adminId, from) {
      const data = await sendRequired(() => client.GET('/admin/activity-log', { params: { query: { adminId, from, limit: 1 } } }))
      return data.total
    },
  }
}
