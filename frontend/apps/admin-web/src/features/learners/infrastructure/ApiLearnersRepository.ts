import type { PelaClient, operations } from '@pela/api-contract'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { LearnersPort } from '../application/ports'
import { toBulkResult, toLearnerDetail, toLearnerPage } from './learnersMappers'
import type { AdminUserDetailDto, AdminUserListDto } from './pendingContracts'

type LearnerSortParam = NonNullable<NonNullable<operations['listLearners']['parameters']['query']>['sort']>

/**
 * Tài khoản người học qua `/admin/users` (openapi, PR #45). Lọc ngày gửi `from`/`to` dạng yyyy-mm-dd theo giờ Việt Nam, tính cả
 * hai đầu (C15). Đình chỉ vĩnh viễn gửi `permanent: true` (không gửi `days`).
 */
export function createApiLearnersRepository(client: PelaClient): LearnersPort {
  return {
    async list(q) {
      const data = await sendRequired(() =>
        client.GET('/admin/users', {
          params: {
            query: {
              q: q.q || undefined,
              status: q.status ?? undefined,
              cefrLevel: q.cefrLevel ?? undefined,
              from: q.from ?? undefined,
              to: q.to ?? undefined,
              sort: q.sort ? (`${q.sort.field}:${q.sort.dir}` as LearnerSortParam) : undefined,
              page: q.page,
              limit: q.pageSize,
            },
          },
        }),
      )
      return toLearnerPage(data as AdminUserListDto)
    },
    async get(userId) {
      const data = await sendRequired(() => client.GET('/admin/users/{userId}', { params: { path: { userId } } }))
      return toLearnerDetail(data as AdminUserDetailDto)
    },
    async suspend(userIds, spec) {
      const body = spec.days === null ? { userIds, permanent: true, reason: spec.reason } : { userIds, days: spec.days, reason: spec.reason }
      return toBulkResult(await sendRequired(() => client.POST('/admin/users/suspend', { body })))
    },
    async unsuspend(userIds) {
      return toBulkResult(await sendRequired(() => client.POST('/admin/users/unsuspend', { body: { userIds } })))
    },
    async remove(userId) {
      const out = await sendRequired(() => client.DELETE('/admin/users/{userId}', { params: { path: { userId } } }))
      return { deletionScheduledAt: out.deletionScheduledAt ?? null }
    },
  }
}
