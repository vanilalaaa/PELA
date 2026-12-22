import type { PelaClient } from '@pela/api-contract'
import { createAppRatingsUseCases, createDashboardUseCases, type AppRatingsUseCases, type DashboardUseCases } from '@/features/dashboard/application/dashboardUseCases'
import { createApiAppRatingsRepository, createApiDashboardRepository } from '@/features/dashboard/infrastructure/ApiDashboardRepository'

export interface DashboardWiringUseCases {
  dashboard: DashboardUseCases
  appRatings: AppRatingsUseCases
}

/**
 * Dashboard và Đánh giá app (UC-20): `/admin/dashboard`, `/admin/app-ratings` (openapi) qua client API thật hoặc client của
 * server giả (cùng client với xác thực và nhật ký). Lọc số sao, kỳ tuần, người đánh giá (API-72) chỉ bật ở mock; phần so
 * sánh kỳ trước (API-71) hiện khi server trả.
 */
export function wireDashboard({ client, mock }: { client: PelaClient; mock: boolean }): DashboardWiringUseCases {
  return {
    dashboard: createDashboardUseCases(createApiDashboardRepository(client)),
    appRatings: createAppRatingsUseCases(createApiAppRatingsRepository(client), { starsFilter: mock, weekRange: mock, reviewer: mock }),
  }
}
