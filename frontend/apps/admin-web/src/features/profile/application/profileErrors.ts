import { ApiRequestError } from '@pela/api-contract'

/** Lỗi khi lưu hồ sơ hoặc đổi ảnh, đã phân loại; chữ ở vi.json `profile.errors.*`. */
export type ProfileFailure =
  | { kind: 'avatarTooLarge'; maxMb: number | null }
  | { kind: 'avatarUnsupported' }
  | { kind: 'invalid' }
  | { kind: 'forbidden' }
  | { kind: 'network' }
  | { kind: 'server' }
  | { kind: 'unknown' }

const toMb = (bytes: unknown): number | null => (typeof bytes === 'number' && bytes > 0 ? Math.round((bytes / 1_048_576) * 10) / 10 : null)

export function mapProfileError(error: unknown): ProfileFailure {
  if (!(error instanceof ApiRequestError)) return { kind: 'unknown' }
  if (error.status === 0) return { kind: 'network' }
  if (error.code === 'AVATAR_TOO_LARGE') return { kind: 'avatarTooLarge', maxMb: toMb((error.details as { maxBytes?: unknown } | undefined)?.maxBytes) }
  if (error.code === 'AVATAR_UNSUPPORTED_TYPE') return { kind: 'avatarUnsupported' }
  if (error.status === 422) return { kind: 'invalid' }
  if (error.status === 403 || error.status === 401) return { kind: 'forbidden' }
  if (error.status >= 500) return { kind: 'server' }
  return { kind: 'unknown' }
}

/** Lỗi tạm thời (mạng, máy chủ, không rõ) thì cho gửi lại đúng ảnh vừa chọn; lỗi do ảnh hoặc quyền thì phải chọn ảnh khác. */
export function canRetryAvatar(failure: ProfileFailure): boolean {
  return failure.kind === 'network' || failure.kind === 'server' || failure.kind === 'unknown'
}
