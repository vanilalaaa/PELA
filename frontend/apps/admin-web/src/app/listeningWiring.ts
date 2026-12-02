import type { PelaClient } from '@pela/api-contract'
import { createApiListeningCatalogRepository } from '@/features/question-bank/infrastructure/ApiListeningCatalogRepository'
import { createApiListeningImportRepository } from '@/features/question-bank/infrastructure/ApiListeningImportRepository'
import type { MockListening } from '@/features/question-bank/infrastructure/mock/createMockListening'
import { createUnavailableListeningCatalog } from '@/features/question-bank/infrastructure/UnavailableListeningCatalog'
import type { DataSource } from './config/dataSources'
import type { ListeningUseCases } from './useCases'

export interface ListeningWiring {
  /** Client API thật; null khi chạy mock hoàn toàn. */
  client: PelaClient | null
  /** Nguồn của `listeningCatalog` (bảng `dataSources`). */
  catalogSource: DataSource
  /** Chỉ có khi build chạy mock (hằng số lúc build, nên bản build thật không chứa mã mock). */
  loadMock?: () => Promise<MockListening>
}

/**
 * Nối nguồn dữ liệu Listening. Không bao giờ trộn mock với API thật trong cùng một luồng:
 * - mock hoàn toàn: nhập + danh sách đều từ server giả;
 * - API: nhập qua API; danh sách qua API nếu `catalogSource = 'api'`, nếu không thì "chưa nối API" (không có dữ liệu mock).
 */
export async function wireListening({ client, catalogSource, loadMock }: ListeningWiring): Promise<ListeningUseCases> {
  if (!client) {
    if (!loadMock) throw new Error('Listening mock is not available in this build')
    const mock = await loadMock()
    return { import: mock.import, catalog: mock.catalog, catalogConnected: true }
  }
  const connected = catalogSource === 'api'
  return {
    import: createApiListeningImportRepository(client),
    catalog: connected ? createApiListeningCatalogRepository(client) : createUnavailableListeningCatalog(),
    catalogConnected: connected,
  }
}
