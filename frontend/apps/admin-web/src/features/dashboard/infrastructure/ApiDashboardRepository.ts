import type { PelaClient } from '@pela/api-contract'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { AppRatingsPort, DashboardPort } from '../application/ports'
import { toDashboard, toRatingsPage } from './dashboardMappers'

/** Dashboard qua `GET /admin/dashboard` (openapi; `previous` là API-71, có thể vắng). */
export function createApiDashboardRepository(client: PelaClient): DashboardPort {
  return {
    async get(range) {
      return toDashboard(await sendRequired(() => client.GET('/admin/dashboard', { params: { query: { range } } })))
    },
  }
}

/** Đánh giá app qua `GET /admin/app-ratings` (openapi; `stars`, `range=week`, `reviewer` là API-72). */
export function createApiAppRatingsRepository(client: PelaClient): AppRatingsPort {
  return {
    async list(q) {
      const data = await sendRequired(() =>
        client.GET('/admin/app-ratings', { params: { query: { range: q.range, stars: q.stars ?? undefined, page: q.page, limit: q.pageSize } } }),
      )
      return toRatingsPage(data, q.range)
    },
  }
}
