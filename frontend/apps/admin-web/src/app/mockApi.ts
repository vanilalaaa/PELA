import type { PelaClient, TokenStore } from '@pela/api-contract'
import { createAdminApiClient, type AdminApiClientDeps } from '@/core/infrastructure/http/createApiClient'
import type { BlockedReason } from '@/core/infrastructure/http/blockedMiddleware'
import type { ServerClock } from '@/core/infrastructure/http/serverClock'
import { createMockAuthServer, isAuthPath } from '@/features/auth/infrastructure/mock/mockAuthServer'
import { createMockAdminDirectoryServer, type StorageLike } from '@/features/admins/infrastructure/mock/mockAdminDirectoryServer'
import { createMockDashboardServer, isDashboardPath } from '@/features/dashboard/infrastructure/mock/mockDashboardServer'
import { createMockStore, type MockStore } from '@/features/learners/infrastructure/mock/mockLearnersStore'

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
 * Một `fetch` giả cho các màn đã có endpoint trong openapi: xác thực (UC-15), Danh bạ/Hồ sơ/Nhật ký (UC-17, UC-30) và
 * Dashboard/Đánh giá app (UC-20), cùng
 * một client thật (Bearer, làm mới phiên, chặn 403, đo lệch giờ). Chỉ nạp khi chạy mock (container.ts import động).
 */
export function createMockApi(deps: MockApiDeps): { client: PelaClient; directory: ReturnType<typeof createMockAdminDirectoryServer>; learnerStore: MockStore } {
  const auth = createMockAuthServer({ latencyMs: deps.latencyMs ?? 400 })
  const directory = createMockAdminDirectoryServer({ storage: deps.storage, latencyMs: deps.latencyMs ?? 300, scenario: deps.scenario })
  // Kho người học dùng chung với trang Tài khoản người học (container.ts truyền cho mock Learners), nên số liệu hai màn khớp nhau.
  const learnerStore = createMockStore({ storage: deps.storage })
  const dashboard = createMockDashboardServer({
    latencyMs: deps.latencyMs ?? 300,
    scenario: deps.scenario,
    recentActivity: (limit) => directory.recentActivity(limit),
    learners: () =>
      learnerStore.data.order.flatMap((id) => {
        const l = learnerStore.data.learners[id]
        if (!l || learnerStore.data.adminIds.includes(id)) return []
        const d = l.dto
        return [{ userId: d.userId, fullName: d.fullName, avatarUrl: d.avatarUrl, createdAt: d.createdAt, cefrLevel: d.cefrLevel, status: d.status, lessonsCompleted: d.lessonsCompleted }]
      }),
  })
  // Client truyền Request (openapi-fetch) hoặc (url, init) (làm mới phiên): chuẩn hóa về Request trước khi định tuyến.
  const fetchFn: NonNullable<AdminApiClientDeps['fetchFn']> = (input, init) => {
    const req = input instanceof Request && !init ? input : new Request(input, init)
    const path = new URL(req.url).pathname.replace(/^.*\/v1/, '')
    if (isAuthPath(req.method, path)) return auth.fetch(req)
    return (isDashboardPath(path) ? dashboard : directory).fetch(req)
  }
  const client = createAdminApiClient({ baseUrl: MOCK_BASE_URL, tokenStore: deps.tokenStore, serverClock: deps.serverClock, onSessionExpired: deps.onSessionExpired, onBlocked: deps.onBlocked, fetchFn })
  return { client, directory, learnerStore }
}
