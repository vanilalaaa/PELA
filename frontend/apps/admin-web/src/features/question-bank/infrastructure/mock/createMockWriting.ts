import { createPelaClient } from '@pela/api-contract'
import adminData from '@pela/fixtures/mock/writing-admin.json'
import type { WritingCatalogPort, WritingImportPort } from '../../application/writingPorts'
import type { WritingOptions } from '../../application/writingTypes'
import { createApiWritingCatalogRepository } from '../ApiWritingCatalogRepository'
import { createApiWritingImportRepository } from '../ApiWritingImportRepository'
import { toWritingJob } from '../writingMappers'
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
 * Mock Writing: `ApiWritingImportRepository` thật chạy trên một `fetch` giả và một `FileUploader` giả (không có Storage), nên mọi
 * DTO đều đi qua cùng bộ chuyển đổi với chế độ API. Chỉ phần chưa có endpoint (API-30 topic và giới hạn, API-31 dải job,
 * API-37 nhập thủ công) đọc trực tiếp kho giả; chúng chỉ tồn tại ở mock (`capabilities` đều true).
 */
export function createMockWriting(options: Omit<MockWritingServerOptions, 'uploads'> = {}): MockWriting {
  const uploads: MockUploadRegistry = new Map()
  const server = createMockWritingServer({ ...options, uploads })
  const client = createPelaClient('http://mock.pela.local/v1', [], { fetch: server.fetch })
  const apiImport = createApiWritingImportRepository(client, createMockFileUploader(uploads))
  const apiCatalog = createApiWritingCatalogRepository(client)
  const store = server.store

  const catalog: WritingCatalogPort = {
    capabilities: { options: true, jobs: true, manualEntry: true },
    listItems: apiCatalog.listItems,
    async getOptions(): Promise<WritingOptions> {
      return { topics: [...adminData.topics], limits: { maxFileBytes: adminData.limits.maxFileBytes } }
    },
    async listJobs() {
      return Object.values(store.data.jobs)
        .sort((a, b) => b.createdAtMs - a.createdAtMs)
        .map((j) => toWritingJob(server.internals.jobDto(j)))
        .filter((j) => j.status !== 'saved' && j.status !== 'cancelled')
    },
  }

  return {
    import: apiImport,
    catalog,
    createJob: (fileName, text) => server.internals.createJob(fileName, text).jobId,
    reset: () => store.reset(),
  }
}
