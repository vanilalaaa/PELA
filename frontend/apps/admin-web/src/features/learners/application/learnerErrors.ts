import { ApiRequestError } from '@pela/api-contract'

/**
 * Lỗi của thao tác trên tài khoản người học đã phân loại; giao diện dịch sang chữ theo `kind` (vi.json `learners.errors.*`).
 * `notFound` gộp cả id không tồn tại lẫn id của Admin: server trả cùng một 404 và giao diện không phân biệt (UC-16 E1).
 */
export type LearnerFailure =
  | { kind: 'notFound' }
  | { kind: 'alreadyPendingDeletion' }
  | { kind: 'invalid' }
  | { kind: 'forbidden' }
  | { kind: 'rateLimited' }
  | { kind: 'network' }
  | { kind: 'server' }
  | { kind: 'unknown' }

export function mapLearnerError(error: unknown): LearnerFailure {
  if (!(error instanceof ApiRequestError)) return { kind: 'unknown' }
  if (error.status === 0) return { kind: 'network' }
  if (error.status === 404) return { kind: 'notFound' }
  if (error.status === 409) return { kind: 'alreadyPendingDeletion' }
  if (error.status === 422) return { kind: 'invalid' }
  if (error.status === 403) return { kind: 'forbidden' }
  if (error.status === 429) return { kind: 'rateLimited' }
  if (error.status >= 500) return { kind: 'server' }
  return { kind: 'unknown' }
}
