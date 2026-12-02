import {
  createAuthMiddleware,
  createPelaClient,
  createRefreshCoordinator,
  toApiRequestError,
  toNetworkError,
  type PelaClient,
  type Schemas,
  type SessionTokens,
  type TokenStore,
} from '@pela/api-contract'
import { createBlockedMiddleware, type BlockedReason } from './blockedMiddleware'
import { browserLocks, withRefreshLock, type Locks } from './refreshLock'
import type { ServerClock } from './serverClock'

export interface AdminApiClientDeps {
  baseUrl: string
  tokenStore: TokenStore
  serverClock: ServerClock
  /** Phiên hết hạn hẳn (refresh bị từ chối): đưa app về trạng thái đăng xuất. */
  onSessionExpired: () => void
  /** 403 giữa phiên: không còn là Admin đang hoạt động, hoặc tài khoản bị đình chỉ/chờ xóa. */
  onBlocked: (reason: BlockedReason) => void
  /** Mặc định Web Locks của trình duyệt. */
  locks?: Locks | null
  fetchFn?: typeof fetch
}

/** POST /auth/refresh gọi thẳng (không qua middleware) để không tự refresh lồng nhau. */
export function createRefreshRequest(baseUrl: string, fetchFn: typeof fetch = (...args) => fetch(...args)) {
  return async (refreshToken: string): Promise<SessionTokens> => {
    let response: Response
    try {
      response = await fetchFn(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      })
    } catch (cause) {
      throw toNetworkError(cause)
    }
    const body: unknown = await response.json().catch(() => null)
    if (!response.ok) throw toApiRequestError(response.status, body, response.headers)
    const tokens = body as Schemas['TokenResponse']
    return { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken }
  }
}

/**
 * Client có kiểu cho /v1: gắn Bearer, làm mới phiên single-flight trong tab (api-contract) và có khóa Web Locks
 * giữa các tab (refreshLock). Đo lệch giờ server từ header Date.
 */
export function createAdminApiClient({ baseUrl, tokenStore, serverClock, onSessionExpired, onBlocked, locks, fetchFn }: AdminApiClientDeps): PelaClient {
  const requestRefresh = withRefreshLock(createRefreshRequest(baseUrl, fetchFn), tokenStore, locks === undefined ? browserLocks() : locks)
  const coordinator = createRefreshCoordinator({ tokenStore, requestRefresh, onSessionExpired })
  return createPelaClient(baseUrl, [serverClock.middleware, createAuthMiddleware({ tokenStore, coordinator, fetchFn }), createBlockedMiddleware(onBlocked)], { fetch: fetchFn })
}
