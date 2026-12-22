import type { AppRatingsPort, DashboardPort } from './ports'
import type { DashboardData, DashboardRange, RatingsCapabilities, RatingsPage, RatingsQuery } from './types'

export interface DashboardUseCases {
  get(range: DashboardRange): Promise<DashboardData>
}

export interface AppRatingsUseCases {
  capabilities: RatingsCapabilities
  /** Bỏ tham số server chưa hỗ trợ (lọc số sao, kỳ tuần) thay vì gửi đi: kỳ tuần đổi về tháng. */
  list(query: RatingsQuery): Promise<RatingsPage>
}

export function createDashboardUseCases(port: DashboardPort): DashboardUseCases {
  return { get: (range) => port.get(range) }
}

export function createAppRatingsUseCases(port: AppRatingsPort, capabilities: RatingsCapabilities): AppRatingsUseCases {
  return {
    capabilities,
    list: (q) =>
      port.list({
        ...q,
        range: q.range === 'week' && !capabilities.weekRange ? 'month' : q.range,
        stars: capabilities.starsFilter ? q.stars : null,
      }),
  }
}
