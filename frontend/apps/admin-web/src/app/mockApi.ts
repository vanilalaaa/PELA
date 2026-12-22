import type { PelaClient, TokenStore } from '@pela/api-contract'
import { createAdminApiClient, type AdminApiClientDeps } from '@/core/infrastructure/http/createApiClient'
import type { BlockedReason } from '@/core/infrastructure/http/blockedMiddleware'
import type { ServerClock } from '@/core/infrastructure/http/serverClock'
import { createMockAuthServer, isAuthPath } from '@/features/auth/infrastructure/mock/mockAuthServer'
import { createMockAdminDirectoryServer, type StorageLike } from '@/features/admins/infrastructure/mock/mockAdminDirectoryServer'

const MOCK_BASE_URL = 'http://mock.pela.local/v1'

export interface MockApiDeps {
  tokenStore: TokenStore
  serverClock: ServerClock
  onSessionExpired: () => void
  onBlocked: (reason: BlockedReason) => void
  storage: StorageLike | null
  scenario: string | null
  /** Độ trễ mỗi yêu cầu (ms); mặc định 400 cho xác thực và 300 cho phần còn lại để thấy trạng thái đang tải. Test đặt 0. */
  latencyMs?: number
}

/**
 * Một `fetch` giả cho các màn đã có endpoint trong openapi: xác thực (UC-15) và Danh bạ/Hồ sơ/Nhật ký (UC-17, UC-30), cùng
 * một client thật (Bearer, làm mới phiên, chặn 403, đo lệch giờ). Chỉ nạp khi chạy mock (container.ts import động).
 */
export function createMockApi(deps: MockApiDeps): { client: PelaClient; directory: ReturnType<typeof createMockAdminDirectoryServer> } {
  const auth = createMockAuthServer({ latencyMs: deps.latencyMs ?? 400 })
  const directory = createMockAdminDirectoryServer({ storage: deps.storage, latencyMs: deps.latencyMs ?? 300, scenario: deps.scenario })
  // Client truyền Request (openapi-fetch) hoặc (url, init) (làm mới phiên): chuẩn hóa về Request trước khi định tuyến.
  const fetchFn: NonNullable<AdminApiClientDeps['fetchFn']> = (input, init) => {
    const req = input instanceof Request && !init ? input : new Request(input, init)
    const path = new URL(req.url).pathname.replace(/^.*\/v1/, '')
    return (isAuthPath(req.method, path) ? auth : directory).fetch(req)
  }
  const client = createAdminApiClient({ baseUrl: MOCK_BASE_URL, tokenStore: deps.tokenStore, serverClock: deps.serverClock, onSessionExpired: deps.onSessionExpired, onBlocked: deps.onBlocked, fetchFn })
  return { client, directory }
}
