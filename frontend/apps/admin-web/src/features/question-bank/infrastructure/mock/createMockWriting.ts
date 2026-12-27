import { createPelaClient } from '@pela/api-contract'
import type { WritingCatalogPort, WritingImportPort } from '../../application/writingPorts'
import { createApiWritingCatalogRepository } from '../ApiWritingCatalogRepository'
import { createApiWritingImportRepository } from '../ApiWritingImportRepository'
import { createMockFileUploader, type MockUploadRegistry } from './mockFileUploader'
import { createMockWritingServer, type MockWritingServerOptions } from './mockWritingServer'

export interface MockWriting {
  import: WritingImportPort
  catalog: WritingCatalogPort
  /** Tạo job từ nội dung tệp, bỏ qua HTTP (test và dev). Trả jobId. */
  createJob(fileName: string, text: string | null): string
  /** Đặt lại kho về dữ liệu mẫu. */
  reset(): void
}

/**
 * Mock Writing: `ApiWritingImportRepository` và `ApiWritingCatalogRepository` thật chạy trên một `fetch` giả và một `FileUploader`
 * giả (không có Storage), nên mọi DTO đều đi qua cùng bộ chuyển đổi với chế độ API. Khác chế độ API duy nhất: bật lọc loại bài
 * và sắp xếp (`listFilters`, API-77) vì server giả nhận các tham số đó.
 */
export function createMockWriting(options: Omit<MockWritingServerOptions, 'uploads'> = {}): MockWriting {
  const uploads: MockUploadRegistry = new Map()
  const server = createMockWritingServer({ ...options, uploads })
  const client = createPelaClient('http://mock.pela.local/v1', [], { fetch: server.fetch })
  return {
    import: createApiWritingImportRepository(client, createMockFileUploader(uploads)),
    catalog: createApiWritingCatalogRepository(client, { listFilters: true }),
    createJob: (fileName, text) => server.internals.createJob(fileName, text).jobId,
    reset: () => server.store.reset(),
  }
}
