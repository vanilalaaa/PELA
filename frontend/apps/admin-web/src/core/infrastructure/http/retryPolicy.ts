import { ApiRequestError } from '@pela/api-contract'

/** Số lần thử lại tối đa của truy vấn (lỗi mạng hoặc 5xx). */
export const MAX_RETRIES = 1

/** Lỗi đáng thử lại: lỗi mạng (không có status, TypeError của fetch) hoặc 5xx. Lỗi 4xx thì không. */
export function isRetryable(error: unknown): boolean {
  if (error instanceof ApiRequestError) return error.status === 0 || error.status >= 500
  return error instanceof TypeError
}

/** Dùng cho `retry` của TanStack Query: không retry 4xx, tối đa 1 lần với lỗi mạng hoặc 5xx. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return failureCount < MAX_RETRIES && isRetryable(error)
}
