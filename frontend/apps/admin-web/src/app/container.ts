import type { PelaClient } from '@pela/api-contract'
import { createAuthUseCases } from '@/features/auth/application/authUseCases'
import type { AuthRepository } from '@/features/auth/application/types'
import { createApiAuthRepository } from '@/features/auth/infrastructure/ApiAuthRepository'
import type { MockAccounts } from '@/features/learners/infrastructure/mock/mockLearnersServer'
import type { LearnersUseCases } from '@/features/learners/application/learnersUseCases'
import { createAdminApiClient } from '@/core/infrastructure/http/createApiClient'
import type { BlockedReason } from '@/core/infrastructure/http/blockedMiddleware'
import { createServerClock } from '@/core/infrastructure/http/serverClock'
import { initI18n } from '@/core/infrastructure/i18n'
import { createLocalStorageTokenStore } from '@/core/infrastructure/storage/localStorageTokenStore'
import type { ReportsUseCases } from '@/features/reports/application/reportsUseCases'
import { createSignedFileUploader } from '@/core/infrastructure/http/signedUpload'
import { wireAdminDirectory, type AdminDirectoryUseCases } from './adminDirectoryWiring'
import { wireDashboard, type DashboardWiringUseCases } from './dashboardWiring'
import { wireLearners } from './learnersWiring'
import { wireListening } from './listeningWiring'
import { wireReports } from './reportsWiring'
import { wireWriting } from './writingWiring'
import type { ListeningUseCases, UseCases, WritingUseCases } from './useCases'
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

/** Chỉ cập nhật trạng thái; chuyển trang do RoleGuard, xóa cache do SessionBridge. */
const onSessionExpired = () => useSession.getState().signOut('expired')
const onBlocked = (reason: BlockedReason) => {
  void tokenStore.clear()
  if (reason === 'notAdmin') useSession.getState().forbid()
  else useSession.getState().signOut('inactive')
}

/** Gọi một lần trước khi render; trả use case để tiêm vào UseCasesProvider. */
export async function bootstrap(): Promise<UseCases> {
  initI18n()
  let repo: AuthRepository
  let listening: ListeningUseCases
  let learners: LearnersUseCases
  let reports: ReportsUseCases
  let writing: WritingUseCases
  let adminDir: AdminDirectoryUseCases
  let dash: DashboardWiringUseCases
  if (USE_MOCK) {
    // Xác thực và Danh bạ/Hồ sơ/Nhật ký chạy trên một fetch giả (server giả), qua client thật (Bearer, làm mới phiên, chặn 403).
    const { createMockApi } = await import('./mockApi')
    // `?mockScenario=` ở lần tải trang: thử trạng thái rỗng, lỗi, không có quyền… (chỉ có ở bản mock).
    const scenario = new URLSearchParams(window.location.search).get('mockScenario')
    const mockApi = createMockApi({
      tokenStore,
      serverClock,
      onSessionExpired,
      onBlocked,
      storage: safeLocalStorage(),
      scenario,
    })
    repo = createApiAuthRepository(mockApi.client)
    dash = wireDashboard({ client: mockApi.client })
    // Server giả Listening (cùng ApiRepository chạy trên một fetch giả); kho lưu localStorage để sống qua lần tải lại trang.
    listening = await wireListening({
      client: null,
      loadMock: async () => {
        const { createMockListening } = await import('@/features/question-bank/infrastructure/mock/createMockListening')
        return createMockListening({ storage: safeLocalStorage(), latencyMs: 250, ttsMs: 1500, jobQueuedMs: 800, jobProcessingMs: 1500 })
      },
    })
    // Server giả Tài khoản người học (cùng ApiLearnersRepository chạy trên một fetch giả); kho localStorage sống qua lần tải lại trang.
    let learnerAccounts: MockAccounts | undefined
    learners = await wireLearners({
      client: null,
      loadMock: async () => {
        const { createMockLearners } = await import('@/features/learners/infrastructure/mock/createMockLearners')
        const mock = createMockLearners({ store: mockApi.learnerStore, latencyMs: 350, scenario })
        learnerAccounts = mock.accounts
        return mock
      },
    })
    // Server giả Report: danh bạ nối vào mock Tài khoản (tên, trạng thái, đình chỉ), nên hai trang luôn khớp.
    reports = await wireReports({
      client: null,
      accounts: learnerAccounts,
      loadMock: async (directory) => {
        const { createMockReports } = await import('@/features/reports/infrastructure/mock/createMockReports')
        return createMockReports({ storage: safeLocalStorage(), latencyMs: 350, directory, scenario })
      },
    })
    writing = await wireWriting({
      client: null,
      loadMock: async () => {
        const { createMockWriting } = await import('@/features/question-bank/infrastructure/mock/createMockWriting')
        return createMockWriting({ storage: safeLocalStorage(), latencyMs: 250, jobQueuedMs: 800, jobProcessingMs: 1500 })
      },
    })
    // Danh bạ Admin, Hồ sơ và Nhật ký: cùng server giả với xác thực; `?mockScenario=empty|error|forbidden|noactivity` thử trạng thái.
    adminDir = await wireAdminDirectory({ client: null, loadMock: async () => ({ server: mockApi.directory, client: mockApi.client }) })
  } else {
    apiClient = createAdminApiClient({
      baseUrl: env.apiBaseUrl!,
      tokenStore,
      serverClock,
      onSessionExpired,
      onBlocked,
    })
    repo = createApiAuthRepository(apiClient)
    listening = await wireListening({ client: apiClient })
    learners = await wireLearners({ client: apiClient })
    reports = await wireReports({ client: apiClient })
    writing = await wireWriting({ client: apiClient, uploader: createSignedFileUploader(apiClient) })
    adminDir = await wireAdminDirectory({ client: apiClient })
    dash = wireDashboard({ client: apiClient })
  }
  return { auth: createAuthUseCases(repo, tokenStore), listening, learners, reports, writing, ...adminDir, ...dash, serverClock }
}

function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}
