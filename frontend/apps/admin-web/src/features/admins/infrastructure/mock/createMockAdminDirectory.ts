import { createPelaClient, type PelaClient } from '@pela/api-contract'
import { createMockAdminDirectoryServer, type MockAdminDirectoryOptions, type MockAdminDirectoryServer } from './mockAdminDirectoryServer'

/**
 * Mock Danh bạ Admin, Hồ sơ và Nhật ký: các `Api*Repository` thật chạy trên một `fetch` giả (server giả mô phỏng đúng endpoint),
 * nên mọi DTO đi qua cùng bộ chuyển đổi với chế độ API.
 */
export function createMockAdminDirectory(options: MockAdminDirectoryOptions = {}): { server: MockAdminDirectoryServer; client: PelaClient } {
  const server = createMockAdminDirectoryServer(options)
  return { server, client: createPelaClient('http://mock.pela.local/v1', [], { fetch: server.fetch }) }
}
