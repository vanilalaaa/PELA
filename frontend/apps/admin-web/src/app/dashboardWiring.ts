import type { PelaClient } from '@pela/api-contract'
import { createAppRatingsUseCases, createDashboardUseCases, type AppRatingsUseCases, type DashboardUseCases } from '@/features/dashboard/application/dashboardUseCases'
import { createApiAppRatingsRepository, createApiDashboardRepository } from '@/features/dashboard/infrastructure/ApiDashboardRepository'

export interface DashboardWiringUseCases {
  dashboard: DashboardUseCases
  appRatings: AppRatingsUseCases
}

/**
 * Dashboard và Đánh giá app (UC-20): `/admin/dashboard`, `/admin/app-ratings` (openapi) qua client API thật hoặc client của
 * server giả (cùng client với xác thực và nhật ký). So sánh kỳ trước (API-71) và người đánh giá (API-72) là trường tùy chọn
 * của openapi: vắng thì giao diện ẩn phần đó.
 */
export function wireDashboard({ client }: { client: PelaClient }): DashboardWiringUseCases {
  return {
    dashboard: createDashboardUseCases(createApiDashboardRepository(client)),
    appRatings: createAppRatingsUseCases(createApiAppRatingsRepository(client)),
  }
}
