import type { PelaClient } from '@pela/api-contract'
import { LISTENING_LIMITS } from '@pela/domain'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { ListeningCatalogPort } from '../application/ports'
import { toListItem } from './listeningMappers'
import { pending } from './pendingContracts'

/**
 * Catalog qua API: danh sách theo `GET /admin/question-bank?skill=listening` (Bảng 6.13, giả định mỗi dòng là một bài nghe).
 * Phần không có endpoint (danh sách giọng và giới hạn, dải job, đổi thứ tự: API-30, 31, 26) **không** gọi mock:
 * `capabilities` báo không có để giao diện ẩn; `getOptions` trả mặc định phía client.
 */
export function createApiListeningCatalogRepository(client: PelaClient): ListeningCatalogPort {
  return {
    capabilities: { options: false, jobs: false, reorder: false },
    async listClips(q) {
      const data = await sendRequired(() =>
        pending(client).GET('/admin/question-bank', {
          params: {
            query: {
              skill: 'listening',
              q: q.q || undefined,
              topic: q.topic ?? undefined,
              cefrLevel: q.cefrLevel ?? undefined,
              status: q.status ?? undefined,
              sort: q.sort ? `${q.sort.field}:${q.sort.dir}` : undefined,
              page: q.page,
              pageSize: q.pageSize,
            },
          },
        }),
      )
      return { items: data.items.map(toListItem), total: data.total }
    },
    async getOptions() {
      return { voices: [], topics: [], limits: { ...LISTENING_LIMITS } }
    },
    async listJobs() {
      return []
    },
    async reorder() {
      throw new Error('Reorder is not available without an endpoint (API-26)')
    },
  }
}
