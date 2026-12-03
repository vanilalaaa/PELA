import type { PelaClient } from '@pela/api-contract'
import { createApiListeningCatalogRepository } from '@/features/question-bank/infrastructure/ApiListeningCatalogRepository'
import { createApiListeningImportRepository } from '@/features/question-bank/infrastructure/ApiListeningImportRepository'
import type { MockListening } from '@/features/question-bank/infrastructure/mock/createMockListening'
import type { ListeningUseCases } from './useCases'

export interface ListeningWiring {
  /** Client API thật; null khi chạy mock hoàn toàn. */
  client: PelaClient | null
  /** Chỉ có khi build chạy mock (hằng số lúc build, nên bản build thật không chứa mã mock). */
  loadMock?: () => Promise<MockListening>
}

/**
 * Nối nguồn dữ liệu Listening. Không trộn mock với API thật: có client thì nhập và danh sách đều qua Bảng 6.13
 * (DTO tạm ở pendingContracts.ts), không có thì mọi thao tác qua server giả. Phần không có trong thiết kế (đổi thứ tự API-26,
 * giọng và giới hạn API-30, dải job API-31) được repository API khai ở `capabilities` nên giao diện ẩn đi, không gọi mock.
 */
export async function wireListening({ client, loadMock }: ListeningWiring): Promise<ListeningUseCases> {
  if (client) return { import: createApiListeningImportRepository(client), catalog: createApiListeningCatalogRepository(client) }
  if (!loadMock) throw new Error('Listening mock is not available in this build')
  const mock = await loadMock()
  return { import: mock.import, catalog: mock.catalog }
}
