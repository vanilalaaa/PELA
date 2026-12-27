import { createPelaClient } from '@pela/api-contract'
import type { ListeningCatalogPort, ListeningImportPort } from '../../application/ports'
import { createApiListeningCatalogRepository } from '../ApiListeningCatalogRepository'
import { createApiListeningImportRepository } from '../ApiListeningImportRepository'
import { createMockListeningServer, type MockServerOptions } from './mockListeningServer'

export interface MockListening {
  import: ListeningImportPort
  catalog: ListeningCatalogPort
  /** Tạo job từ nội dung CSV, bỏ qua HTTP (test và dev). Trả jobId. */
  createJob(csvText: string): string
  /** Đặt lại kho về dữ liệu mẫu (cho test và nút dev). */
  reset(): void
}

/**
 * Mock Listening: `ApiListeningImportRepository` và `ApiListeningCatalogRepository` thật chạy trên một `fetch` giả, nên mọi DTO đều đi
 * qua cùng bộ chuyển đổi với chế độ API. Khác chế độ API: bật các phần server giả có mà server thật chưa có (API-77: thời lượng,
 * trạng thái audio, sắp xếp, đổi thứ tự; kiểm lại một bài).
 */
export function createMockListening(options: MockServerOptions = {}): MockListening {
  const server = createMockListeningServer(options)
  const client = createPelaClient('http://mock.pela.local/v1', [], { fetch: server.fetch })
  return {
    import: createApiListeningImportRepository(client),
    catalog: createApiListeningCatalogRepository(client, { options: true, jobs: true, reorder: true, listExtras: true, clipReprocess: true }),
    createJob: (text) => server.internals.createJob(text).jobId,
    reset: () => server.store.reset(),
  }
}
