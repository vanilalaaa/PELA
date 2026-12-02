import { LISTENING_LIMITS } from '@pela/domain'
import type { ListeningCatalogPort } from '../application/ports'

/** Catalog khi nhập chạy API thật nhưng danh sách chưa có endpoint: không có dữ liệu, không gọi mock. */
export function createUnavailableListeningCatalog(): ListeningCatalogPort {
  return {
    capabilities: { options: false, jobs: false, reorder: false },
    async listClips() {
      throw new Error('Listening catalog is not connected to the API')
    },
    async getOptions() {
      return { voices: [], topics: [], limits: { ...LISTENING_LIMITS } }
    },
    async listJobs() {
      return []
    },
    async reorder() {
      throw new Error('Listening catalog is not connected to the API')
    },
  }
}
