import type { PelaClient } from '@pela/api-contract'
import type { FileUploader } from '@/core/application/fileUploader'
import { createApiWritingCatalogRepository } from '@/features/question-bank/infrastructure/ApiWritingCatalogRepository'
import { createApiWritingImportRepository } from '@/features/question-bank/infrastructure/ApiWritingImportRepository'
import type { MockWriting } from '@/features/question-bank/infrastructure/mock/createMockWriting'
import { createUnavailableWritingCatalog, createUnavailableWritingImport } from '@/features/question-bank/infrastructure/UnavailableWriting'
import type { DataSource } from './config/dataSources'
import type { WritingUseCases } from './useCases'

export interface WritingWiring {
  /** Client API thật; null khi chạy mock hoàn toàn. */
  client: PelaClient | null
  /** Nguồn của `writingImport` và `writingCatalog` (bảng `dataSources`). */
  importSource: DataSource
  catalogSource: DataSource
  /** Tải tệp lên signed URL (chỉ cần khi có client). */
  uploader?: FileUploader
  /** Chỉ có khi build chạy mock (hằng số lúc build, nên bản build thật không chứa mã mock). */
  loadMock?: () => Promise<MockWriting>
}

/**
 * Nối nguồn dữ liệu Writing. Không bao giờ trộn mock với API thật trong cùng một luồng:
 * - mock hoàn toàn: nhập + danh sách đều từ server giả;
 * - API: nhập chỉ chạy khi `importSource = 'api'` (cần `uploader`), danh sách khi `catalogSource = 'api'`; thiếu một trong hai thì
 *   cả Writing "chưa nối API" (không có dữ liệu mock, không gọi mạng).
 */
export async function wireWriting({ client, importSource, catalogSource, uploader, loadMock }: WritingWiring): Promise<WritingUseCases> {
  if (!client) {
    if (!loadMock) throw new Error('Writing mock is not available in this build')
    const mock = await loadMock()
    return { import: mock.import, catalog: mock.catalog, connected: true }
  }
  if (importSource !== 'api' || catalogSource !== 'api' || !uploader) {
    return { import: createUnavailableWritingImport(), catalog: createUnavailableWritingCatalog(), connected: false }
  }
  return { import: createApiWritingImportRepository(client, uploader), catalog: createApiWritingCatalogRepository(client), connected: true }
}
