import type { AppRatingsPort, DashboardPort } from './ports'
import type { DashboardData, DashboardRange, RatingsPage, RatingsQuery } from './types'

export interface DashboardUseCases {
  get(range: DashboardRange): Promise<DashboardData>
}

export interface AppRatingsUseCases {
  list(query: RatingsQuery): Promise<RatingsPage>
}

export function createDashboardUseCases(port: DashboardPort): DashboardUseCases {
  return { get: (range) => port.get(range) }
}

export function createAppRatingsUseCases(port: AppRatingsPort): AppRatingsUseCases {
  return { list: (q) => port.list(q) }
}
