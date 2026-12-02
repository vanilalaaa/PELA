import { ApiRequestError, type SessionTokens, type TokenStore } from '@pela/api-contract'

/** Tên khóa Web Locks dùng chung mọi tab của admin-web. */
export const REFRESH_LOCK_NAME = 'pela-admin-refresh'

/** Phần của Web Locks API cần dùng (tiêm vào để test). */
export interface Locks {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>
}

/** Web Locks của trình duyệt; null nếu không hỗ trợ (khi đó chỉ còn single-flight trong một tab). */
export function browserLocks(): Locks | null {
  if (typeof navigator === 'undefined' || !('locks' in navigator)) return null
  return { request: (name, callback) => navigator.locks.request(name, callback) as Promise<never> }
}

/** Khóa trong bộ nhớ (cho test): các `request` cùng tên chạy lần lượt. */
export function createMemoryLocks(): Locks {
  const tails = new Map<string, Promise<unknown>>()
  return {
    request(name, callback) {
      const run = (tails.get(name) ?? Promise.resolve()).then(callback, callback)
      tails.set(name, run.catch(() => undefined))
      return run
    },
  }
}

/**
 * Bọc lời gọi POST /auth/refresh để nhiều tab không refresh cùng lúc. Refresh token của Supabase xoay vòng, nên hai tab
 * cùng dùng token cũ thì tab chậm hơn bị từ chối và đăng xuất oan. Cách làm: giành khóa → đọc lại token trong
 * localStorage → nếu refresh token đã khác token mà tab này định dùng (tab khác vừa làm mới xong) thì dùng luôn token mới,
 * **không gọi /auth/refresh**; chỉ gọi khi token vẫn như cũ.
 */
export function withRefreshLock(
  requestRefresh: (refreshToken: string) => Promise<SessionTokens>,
  tokenStore: TokenStore,
  locks: Locks | null,
): (refreshToken: string) => Promise<SessionTokens> {
  if (!locks) return requestRefresh
  return (refreshToken) =>
    locks.request(REFRESH_LOCK_NAME, async () => {
      const latest = await tokenStore.get()
      // Phiên đã bị xóa ở tab khác (đăng xuất) trong lúc chờ khóa: không làm mới nữa.
      if (!latest) throw new ApiRequestError(401, 'SESSION_CLEARED', 'Session was cleared in another tab')
      if (latest.refreshToken !== refreshToken) return latest
      return requestRefresh(refreshToken)
    })
}
