import { ApiRequestError } from '@pela/api-contract'

/** Lỗi thao tác Report đã phân loại; giao diện dịch sang chữ theo `kind` (vi.json `reports.errors.*`). */
export type ReportFailure =
  | { kind: 'notFound' }
  | { kind: 'targetAlreadySuspended' }
  | { kind: 'targetPendingDeletion' }
  | { kind: 'targetDeleted' }
  | { kind: 'alreadyClosed' }
  | { kind: 'conflict' }
  | { kind: 'invalid' }
  | { kind: 'forbidden' }
  | { kind: 'rateLimited' }
  | { kind: 'network' }
  | { kind: 'server' }
  | { kind: 'unknown' }

export function mapReportError(error: unknown): ReportFailure {
  if (!(error instanceof ApiRequestError)) return { kind: 'unknown' }
  if (error.status === 0) return { kind: 'network' }
  if (error.status === 404) return { kind: 'notFound' }
  if (error.status === 409) {
    if (error.code === 'ACCOUNT_ALREADY_SUSPENDED') return { kind: 'targetAlreadySuspended' }
    if (error.code === 'ACCOUNT_PENDING_DELETION') return { kind: 'targetPendingDeletion' }
    if (error.code === 'REPORT_ALREADY_CLOSED') return { kind: 'alreadyClosed' }
    // UC-29 E1: tài khoản bị report đã xóa hẳn, report tự đóng.
    if (error.code === 'REPORTED_USER_DELETED') return { kind: 'targetDeleted' }
    return { kind: 'conflict' }
  }
  if (error.status === 422) return { kind: 'invalid' }
  if (error.status === 403) return { kind: 'forbidden' }
  if (error.status === 429) return { kind: 'rateLimited' }
  if (error.status >= 500) return { kind: 'server' }
  return { kind: 'unknown' }
}

/** 409 mà trạng thái đã đổi do người khác: giao diện tải lại report và báo trạng thái mới. */
export const isStaleConflict = (f: ReportFailure) => f.kind === 'targetAlreadySuspended' || f.kind === 'targetPendingDeletion' || f.kind === 'alreadyClosed' || f.kind === 'targetDeleted'
