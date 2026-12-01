import { createPelaClient, type Middleware, type PelaClient } from '@pela/api-contract'

/**
 * Client gọi API admin (`/v1/admin/*`). Chỉ gọi qua createPelaClient của @pela/api-contract, không tự viết fetch.
 * Đợt 2 thêm middleware Bearer và làm mới phiên.
 */
export function createApiClient(baseUrl: string, middleware: readonly Middleware[] = []): PelaClient {
  return createPelaClient(baseUrl, middleware)
}
