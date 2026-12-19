import { createPelaClient } from '@pela/api-contract'
import type { ReportsPort } from '../../application/ports'
import { createApiReportsRepository } from '../ApiReportsRepository'
import { createMockReportsServer, type MockServerOptions } from './mockReportsServer'

export interface MockReports {
  reports: ReportsPort
  /** Đặt lại kho về dữ liệu mẫu (cho test và nút dev). */
  reset(): void
}

/**
 * Mock Report: `ApiReportsRepository` thật chạy trên một `fetch` giả (server giả mô phỏng đúng endpoint), nên mọi DTO đi qua cùng
 * bộ chuyển đổi với chế độ API. Truyền `directory` để nối vào mock Tài khoản người học (xem `app/reportsWiring.ts`).
 */
export function createMockReports(options: MockServerOptions = {}): MockReports {
  const server = createMockReportsServer(options)
  const client = createPelaClient('http://mock.pela.local/v1', [], { fetch: server.fetch })
  return { reports: createApiReportsRepository(client), reset: () => server.store.reset() }
}
