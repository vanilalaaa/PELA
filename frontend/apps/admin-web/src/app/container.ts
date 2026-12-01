import type { PelaClient } from '@pela/api-contract'
import { createApiClient } from '@/core/infrastructure/http/createApiClient'
import { initI18n } from '@/core/infrastructure/i18n'
import { readApiBaseUrl, resolveDataSource, type FeatureName } from './config/dataSources'
import { createQueryClient } from './queryClient'
import { useSession } from './session/sessionStore'

/**
 * Composition root duy nhất của admin-web: chọn mock hay API, tạo QueryClient và ApiClient, khởi tạo i18n.
 * Chỉ nơi này (và providers.tsx, main.tsx) được nối hạ tầng vào ứng dụng.
 */
const env = {
  forced: import.meta.env.VITE_DATA_SOURCE,
  apiBaseUrl: readApiBaseUrl(import.meta.env.VITE_API_BASE_URL),
}

export const queryClient = createQueryClient()

/** null khi chưa cấu hình VITE_API_BASE_URL (mọi màn chạy mock). */
export const apiClient: PelaClient | null = env.apiBaseUrl ? createApiClient(env.apiBaseUrl) : null

export const sourceOf = (feature: FeatureName) => resolveDataSource(feature, env)

/**
 * Phiên Admin giả cho chế độ mock. Điều kiện là hằng số lúc build: bản build thật (không đặt
 * VITE_DATA_SOURCE=mock) loại bỏ nhánh này nên không chứa dữ liệu mẫu.
 */
async function loadMockSession() {
  if (import.meta.env.VITE_DATA_SOURCE === 'mock') {
    const { default: me } = await import('@pela/fixtures/mock/admin-session.json')
    useSession.getState().setMe({ adminId: me.adminId, fullName: me.fullName, email: me.email, avatarUrl: me.avatarUrl })
  }
}

/** Gọi một lần trước khi render. */
export async function bootstrap() {
  initI18n()
  await loadMockSession()
}
