import { ApiRequestError } from '@pela/api-contract'

/**
 * Lỗi của thao tác trên tài khoản người học đã phân loại theo mã openapi; giao diện dịch sang chữ theo `kind`
 * (vi.json `learners.errors.*`). `notFound` gộp id không tồn tại và id của Admin khi xem (404 `USER_NOT_FOUND`, UC-16 E1);
 * thao tác trên tài khoản Admin bị 403 `TARGET_IS_ADMIN` (`targetIsAdmin`).
 */
export type LearnerFailure =
  | { kind: 'notFound' }
  | { kind: 'targetIsAdmin' }
  | { kind: 'alreadySuspended' }
  | { kind: 'alreadyPendingDeletion' }
  | { kind: 'notSuspended' }
  | { kind: 'invalid' }
  | { kind: 'forbidden' }
  | { kind: 'rateLimited' }
  | { kind: 'network' }
  | { kind: 'server' }
  | { kind: 'unknown' }

const BY_CODE: Record<string, LearnerFailure['kind']> = {
  USER_NOT_FOUND: 'notFound',
  TARGET_IS_ADMIN: 'targetIsAdmin',
  ACCOUNT_ALREADY_SUSPENDED: 'alreadySuspended',
  ACCOUNT_PENDING_DELETION: 'alreadyPendingDeletion',
  NOT_SUSPENDED: 'notSuspended',
}

export function mapLearnerError(error: unknown): LearnerFailure {
  if (!(error instanceof ApiRequestError)) return { kind: 'unknown' }
  if (error.status === 0) return { kind: 'network' }
  const byCode = BY_CODE[error.code]
  if (byCode) return { kind: byCode }
  if (error.status === 404) return { kind: 'notFound' }
  if (error.status === 409) return { kind: 'alreadyPendingDeletion' }
  if (error.status === 422) return { kind: 'invalid' }
  if (error.status === 403) return { kind: 'forbidden' }
  if (error.status === 429) return { kind: 'rateLimited' }
  if (error.status >= 500) return { kind: 'server' }
  return { kind: 'unknown' }
}
