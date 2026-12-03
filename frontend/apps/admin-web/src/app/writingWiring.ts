import type { PelaClient } from '@pela/api-contract'
import type { FileUploader } from '@/core/application/fileUploader'
import { createApiWritingCatalogRepository } from '@/features/question-bank/infrastructure/ApiWritingCatalogRepository'
import { createApiWritingImportRepository } from '@/features/question-bank/infrastructure/ApiWritingImportRepository'
import type { MockWriting } from '@/features/question-bank/infrastructure/mock/createMockWriting'
import type { WritingUseCases } from './useCases'

export interface WritingWiring {
  /** Client API thật; null khi chạy mock hoàn toàn. */
  client: PelaClient | null
  /** Tải tệp lên signed URL (bắt buộc khi có client). */
  uploader?: FileUploader
  /** Chỉ có khi build chạy mock (hằng số lúc build, nên bản build thật không chứa mã mock). */
  loadMock?: () => Promise<MockWriting>
}

/**
 * Nối nguồn dữ liệu Writing. Không trộn mock với API thật: có client thì mọi thao tác qua `/admin/imports` và
 * `/admin/question-bank` (Bảng 6.13, API-34…API-36, DTO tạm ở pendingContracts.ts), không có thì mọi thao tác qua server giả.
 * Phần không có trong thiết kế (nhập thủ công API-37, topic API-30, dải job API-31) được repository API khai ở `capabilities`
 * nên giao diện ẩn đi, không gọi mock.
 */
export async function wireWriting({ client, uploader, loadMock }: WritingWiring): Promise<WritingUseCases> {
  if (client) {
    if (!uploader) throw new Error('Writing import needs a file uploader')
    return { import: createApiWritingImportRepository(client, uploader), catalog: createApiWritingCatalogRepository(client) }
  }
  if (!loadMock) throw new Error('Writing mock is not available in this build')
  const mock = await loadMock()
  return { import: mock.import, catalog: mock.catalog }
}
