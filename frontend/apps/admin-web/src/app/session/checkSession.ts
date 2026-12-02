import { ApiRequestError } from '@pela/api-contract'
import type { AuthUseCases } from '@/features/auth/application/authUseCases'
import type { AdminMe } from '@/features/auth/application/types'
import { NotAdminError } from '@/features/auth/application/types'

export type SessionCheck =
  | { kind: 'signedIn'; me: AdminMe }
  | { kind: 'signedOut' }
  /** 401 khi khôi phục phiên (refresh cũng thất bại): phiên hết hạn. */
  | { kind: 'expired' }
  /** Không phải Admin đang hoạt động (UC-15 E2). */
  | { kind: 'forbidden' }
  /** Tài khoản bị đình chỉ hoặc chờ xóa. */
  | { kind: 'inactive' }
  /** Mất mạng hoặc lỗi máy chủ: giữ token, cho Thử lại. */
  | { kind: 'retry' }

/** Khôi phục phiên khi mở app (RoleGuard, UC-15, SEC-3) và phân loại kết quả. `onDropSession` xóa token khi phiên không dùng được. */
export async function checkSession(auth: AuthUseCases, onDropSession: () => Promise<void>): Promise<SessionCheck> {
  try {
    const me = await auth.loadSession()
    return me ? { kind: 'signedIn', me } : { kind: 'signedOut' }
  } catch (error) {
    if (error instanceof NotAdminError) return { kind: 'forbidden' }
    if (error instanceof ApiRequestError) {
      if (error.status === 403 && error.code === 'ADMIN_REQUIRED') return { kind: 'forbidden' }
      if (error.status === 403) {
        await onDropSession()
        return { kind: 'inactive' }
      }
      if (error.status === 401) {
        await onDropSession()
        return { kind: 'expired' }
      }
    }
    return { kind: 'retry' }
  }
}
