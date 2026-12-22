import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useUseCases } from '@/app/useCases'
import type { DashboardRange, RatingsQuery } from '../application/types'

export const dashboardKeys = {
  get: (range: DashboardRange) => ['dashboard', range] as const,
  ratings: (q: RatingsQuery) => ['app-ratings', q] as const,
}

/** Số liệu Dashboard theo kỳ; giữ số liệu kỳ cũ trong lúc tải kỳ mới. */
export function useDashboard(range: DashboardRange) {
  const { dashboard } = useUseCases()
  return useQuery({ queryKey: dashboardKeys.get(range), queryFn: () => dashboard.get(range), placeholderData: keepPreviousData, retry: false })
}

/** Một trang Đánh giá app kèm tổng hợp và xu hướng. */
export function useAppRatings(query: RatingsQuery) {
  const { appRatings } = useUseCases()
  return useQuery({ queryKey: dashboardKeys.ratings(query), queryFn: () => appRatings.list(query), placeholderData: keepPreviousData, retry: false })
}
