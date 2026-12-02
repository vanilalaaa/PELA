import type { PelaClient } from '@pela/api-contract'
import { createAuthUseCases } from '@/features/auth/application/authUseCases'
import type { AuthRepository } from '@/features/auth/application/types'
import { createApiAuthRepository } from '@/features/auth/infrastructure/ApiAuthRepository'
import { createAdminApiClient } from '@/core/infrastructure/http/createApiClient'
import { createServerClock } from '@/core/infrastructure/http/serverClock'
import { initI18n } from '@/core/infrastructure/i18n'
import { createLocalStorageTokenStore } from '@/core/infrastructure/storage/localStorageTokenStore'
import type { UseCases } from './useCases'
import { readApiBaseUrl, resolveDataSource, type FeatureName } from './config/dataSources'
import { createQueryClient } from './queryClient'
import { useSession } from './session/sessionStore'

/**
 * Composition root duy nhất của admin-web: chọn mock hay API, tạo QueryClient, TokenStore và ApiClient, khởi tạo i18n.
 * Chỉ nơi này (và providers.tsx, main.tsx) được nối hạ tầng vào ứng dụng.
 */
const env = {
  forced: import.meta.env.VITE_DATA_SOURCE,
  apiBaseUrl: readApiBaseUrl(import.meta.env.VITE_API_BASE_URL),
}

export const queryClient = createQueryClient()
/** Phiên Admin luôn nằm ở localStorage (đọc lại mỗi lần, mọi tab dùng chung). */
export const tokenStore = createLocalStorageTokenStore()
export const serverClock = createServerClock()

/** null khi chạy mock (chưa cấu hình VITE_API_BASE_URL hoặc VITE_DATA_SOURCE=mock). */
export let apiClient: PelaClient | null = null

export const sourceOf = (feature: FeatureName) => resolveDataSource(feature, env)

/**
 * Điều kiện này là hằng số lúc build: bản build có VITE_API_BASE_URL (và không ép mock) loại bỏ nhánh mock nên không
 * chứa fixture hay mã mock.
 */
const USE_MOCK = import.meta.env.VITE_DATA_SOURCE === 'mock' || !import.meta.env.VITE_API_BASE_URL

/** Gọi một lần trước khi render; trả use case để tiêm vào UseCasesProvider. */
export async function bootstrap(): Promise<UseCases> {
  initI18n()
  let repo: AuthRepository
  if (USE_MOCK) {
    const { createMockAuthRepository } = await import('@/features/auth/infrastructure/mock/MockAuthRepository')
    repo = createMockAuthRepository({ tokenStore, delayMs: 400 })
  } else {
    apiClient = createAdminApiClient({
      baseUrl: env.apiBaseUrl!,
      tokenStore,
      serverClock,
      // Chỉ cập nhật trạng thái; chuyển trang do RoleGuard, xóa cache do SessionBridge.
      onSessionExpired: () => useSession.getState().signOut('expired'),
      onBlocked: (reason) => {
        void tokenStore.clear()
        if (reason === 'notAdmin') useSession.getState().forbid()
        else useSession.getState().signOut('inactive')
      },
    })
    repo = createApiAuthRepository(apiClient)
  }
  return { auth: createAuthUseCases(repo, tokenStore), serverClock }
}
