import { ApiRequestError } from '@pela/api-contract'
import { NotAdminError } from './types'

/** Lỗi đăng nhập đã phân loại; màn tự dịch sang chữ (vi.json `login.errors.*`). */
export type LoginError =
  | { kind: 'invalidCredentials' }
  | { kind: 'notAdmin' }
  /** Tạm khóa do nhập sai nhiều lần (UC-15 E3). `until` là mốc ISO của server; null nếu server không gửi. */
  | { kind: 'locked'; until: string | null }
  | { kind: 'inactive' }
  | { kind: 'tooMany'; retryAfterSec: number | null }
  | { kind: 'network' }
  | { kind: 'server' }
  | { kind: 'unknown' }

const INACTIVE_CODES = new Set(['ACCOUNT_SUSPENDED', 'ACCOUNT_PENDING_DELETION', 'EMAIL_NOT_VERIFIED'])

function lockedUntil(details: unknown): string | null {
  if (typeof details !== 'object' || details === null) return null
  const value = (details as { lockedUntil?: unknown }).lockedUntil
  return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null
}

/** Ánh xạ lỗi của luồng đăng nhập (login + GET /admin/me) sang loại lỗi của màn (UC-15 E1–E3, ADMIN-FLOW-7). */
export function mapLoginError(error: unknown): LoginError {
  if (error instanceof NotAdminError) return { kind: 'notAdmin' }
  if (!(error instanceof ApiRequestError)) return { kind: 'unknown' }
  if (error.status === 0) return { kind: 'network' }
  if (error.status === 401 && error.code === 'INVALID_CREDENTIALS') return { kind: 'invalidCredentials' }
  if (error.status === 423 || error.code === 'ACCOUNT_LOCKED') return { kind: 'locked', until: lockedUntil(error.details) }
  if (error.status === 403 && error.code === 'ADMIN_REQUIRED') return { kind: 'notAdmin' }
  if (error.status === 403 && INACTIVE_CODES.has(error.code)) return { kind: 'inactive' }
  if (error.status === 429) return { kind: 'tooMany', retryAfterSec: error.retryAfterSec }
  if (error.status >= 500) return { kind: 'server' }
  return { kind: 'unknown' }
}

/** Chỉ sai email/mật khẩu mới xóa mật khẩu và focus ô mật khẩu; mọi lỗi khác (khóa, 429, mạng, máy chủ…) giữ nguyên cả hai ô. */
export const clearsPassword = (e: LoginError) => e.kind === 'invalidCredentials'

/** So sánh email giữa các lần thử: bỏ khoảng trắng hai đầu, chữ thường (khóa đăng nhập theo tài khoản, Auth.Login.Lockout). */
export const normalizeEmail = (email: string) => email.trim().toLowerCase()
