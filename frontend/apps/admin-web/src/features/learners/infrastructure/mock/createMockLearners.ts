import { createPelaClient } from '@pela/api-contract'
import type { LearnersPort } from '../../application/ports'
import { createApiLearnersRepository } from '../ApiLearnersRepository'
import { createMockLearnersServer, type MockAccounts, type MockServerOptions } from './mockLearnersServer'

export interface MockLearners {
  learners: LearnersPort
  /** Cầu nối đọc/ghi kho cho mock Report (một lượt, không qua fetch giả). */
  accounts: MockAccounts
  /** Id Admin mà server giả coi như không tồn tại (UC-16 E1), cho test và dev. */
  adminId: string
  /** Đặt lại kho về dữ liệu mẫu (cho test và nút dev). */
  reset(): void
}

/**
 * Mock Tài khoản người học: `ApiLearnersRepository` thật chạy trên một `fetch` giả (server giả mô phỏng đúng endpoint), nên mọi
 * DTO đi qua cùng bộ chuyển đổi với chế độ API. Không có phần nào đọc/ghi kho trực tiếp.
 */
export function createMockLearners(options: MockServerOptions = {}): MockLearners {
  const server = createMockLearnersServer(options)
  const client = createPelaClient('http://mock.pela.local/v1', [], { fetch: server.fetch })
  return { learners: createApiLearnersRepository(client), accounts: server.accounts, adminId: server.adminId, reset: () => server.store.reset() }
}
