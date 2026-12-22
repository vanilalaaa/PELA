import type { PelaClient } from '@pela/api-contract'
import { toActivityEntry } from '@/core/application/adminActivity'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { ActivityLogPort } from '../application/ports'

/** Nhật ký qua `GET /admin/activity-log` và `GET /admin/admins` (openapi). Server chỉ lọc một `actionType` (API-69). */
export function createApiActivityLogRepository(client: PelaClient): ActivityLogPort {
  return {
    async list(q) {
      const data = await sendRequired(() =>
        client.GET('/admin/activity-log', {
          params: {
            query: {
              adminId: q.adminId ?? undefined,
              actionType: q.actionTypes && q.actionTypes.length > 0 ? q.actionTypes.join(',') : undefined,
              from: q.from ?? undefined,
              to: q.to ?? undefined,
              page: q.page,
              limit: q.pageSize,
            },
          },
        }),
      )
      return { items: data.items.map(toActivityEntry), total: data.total }
    },
    async admins() {
      const data = await sendRequired(() => client.GET('/admin/admins', { params: { query: {} } }))
      return data.items.map((a) => ({ adminId: a.userId, fullName: a.fullName ?? a.email ?? a.userId, email: a.email ?? null }))
    },
  }
}
