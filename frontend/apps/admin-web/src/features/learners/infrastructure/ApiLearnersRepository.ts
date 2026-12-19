import type { PelaClient } from '@pela/api-contract'
import { toApiDateRange } from '@/core/format'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { LearnersPort } from '../application/ports'
import { toLearnerDetail, toLearnerPage } from './learnersMappers'
import { pending } from './pendingContracts'

/** Tài khoản người học qua `/admin/users` (Bảng 6.13, API-41…44). Ngày lọc đổi sang khoảng nửa mở +07:00 bằng `toApiDateRange`. */
export function createApiLearnersRepository(client: PelaClient): LearnersPort {
  const api = pending(client)
  return {
    async list(q) {
      const range = toApiDateRange(q.from, q.to)
      const data = await sendRequired(() =>
        api.GET('/admin/users', {
          params: {
            query: {
              q: q.q || undefined,
              status: q.status ?? undefined,
              cefrLevel: q.cefrLevel ?? undefined,
              registeredFrom: range.from ?? undefined,
              registeredTo: range.to ?? undefined,
              sort: q.sort ? `${q.sort.field}:${q.sort.dir}` : undefined,
              page: q.page,
              pageSize: q.pageSize,
            },
          },
        }),
      )
      return toLearnerPage(data)
    },
    async get(userId) {
      return toLearnerDetail(await sendRequired(() => api.GET('/admin/users/{userId}', { params: { path: { userId } } })))
    },
    async suspend(userIds, spec) {
      return sendRequired(() => api.POST('/admin/users/suspend', { body: { userIds, days: spec.days, reason: spec.reason } }))
    },
    async unsuspend(userIds) {
      return sendRequired(() => api.POST('/admin/users/unsuspend', { body: { userIds } }))
    },
    async remove(userId) {
      const out = await sendRequired(() => api.DELETE('/admin/users/{userId}', { params: { path: { userId } } }))
      return { deletionScheduledAt: out.deletionScheduledAt }
    },
  }
}
