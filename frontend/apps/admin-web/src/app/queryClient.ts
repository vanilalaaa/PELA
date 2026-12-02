import { QueryClient } from '@tanstack/react-query'
import { shouldRetry } from '@/core/infrastructure/http/retryPolicy'

/**
 * QueryClient mặc định: không retry lỗi 4xx; retry tối đa 1 lần với lỗi mạng hoặc 5xx;
 * không tự refetch khi quay lại tab (Admin tự bấm làm mới).
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry, refetchOnWindowFocus: false, staleTime: 30_000 },
      mutations: { retry: false },
    },
  })
}
