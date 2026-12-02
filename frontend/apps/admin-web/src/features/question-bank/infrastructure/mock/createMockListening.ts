import { ApiRequestError, createPelaClient } from '@pela/api-contract'
import adminData from '@pela/fixtures/mock/listening-admin.json'
import type { ListeningCatalogPort, ListeningImportPort } from '../../application/ports'
import type { ListeningOptions } from '../../application/types'
import { createApiListeningCatalogRepository } from '../ApiListeningCatalogRepository'
import { createApiListeningImportRepository } from '../ApiListeningImportRepository'
import { toImportJob } from '../listeningMappers'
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
 * Mock Listening: `ApiListeningImportRepository` thật chạy trên một `fetch` giả (server giả mô phỏng đúng endpoint), nên mọi
 * DTO đều đi qua cùng bộ chuyển đổi với chế độ API. Chỉ các phần chưa có endpoint (API-30 giọng và giới hạn, API-31 dải job,
 * API-26 đổi thứ tự) đọc/ghi trực tiếp kho giả; chúng chỉ tồn tại ở mock (`capabilities` đều true).
 */
export function createMockListening(options: MockServerOptions = {}): MockListening {
  const server = createMockListeningServer(options)
  const client = createPelaClient('http://mock.pela.local/v1', [], { fetch: server.fetch })
  const apiImport = createApiListeningImportRepository(client)
  const apiCatalog = createApiListeningCatalogRepository(client)
  const store = server.store

  const catalog: ListeningCatalogPort = {
    capabilities: { options: true, jobs: true, reorder: true },
    listClips: apiCatalog.listClips,
    async getOptions(): Promise<ListeningOptions> {
      return { voices: [...adminData.voices], topics: [...adminData.topics], limits: { ...adminData.limits } }
    },
    async listJobs() {
      return Object.values(store.data.jobs)
        .sort((a, b) => b.createdAtMs - a.createdAtMs)
        .map((j) => toImportJob(server.internals.jobDto(j)))
        .filter((j) => j.status !== 'saved' && j.status !== 'cancelled')
    },
    async reorder(topic, cefrLevel, clipIds) {
      const group = Object.values(store.data.saved).filter((s) => s.dto.topic === topic && s.dto.cefrLevel === cefrLevel && s.dto.status === 'published')
      const same = clipIds.length === group.length && group.every((s) => clipIds.includes(s.dto.clipId)) && new Set(clipIds).size === clipIds.length
      if (!same) throw new ApiRequestError(422, 'CLIP_ORDER_MISMATCH', 'CLIP_ORDER_MISMATCH')
      clipIds.forEach((id, i) => {
        store.data.saved[id]!.dto.orderIndex = i + 1
      })
      store.save()
    },
  }

  return {
    import: apiImport,
    catalog,
    createJob: (text) => server.internals.createJob(text).jobId,
    reset: () => store.reset(),
  }
}
