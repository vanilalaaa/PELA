import type { PelaClient } from '@pela/api-contract'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { WritingCatalogPort } from '../application/writingPorts'
import { pendingWriting } from './pendingContracts'
import { toListItem } from './writingMappers'

/**
 * Catalog Writing qua API: `GET /admin/question-bank?skill=writing` (API-36). Phần chưa có endpoint (topic và giới hạn API-30,
 * dải job API-31, nhập thủ công API-37) **không** gọi mock: `capabilities` báo không có để giao diện ẩn.
 */
export function createApiWritingCatalogRepository(client: PelaClient): WritingCatalogPort {
  return {
    capabilities: { options: false, jobs: false, manualEntry: false },
    async listItems(q) {
      const data = await sendRequired(() =>
        pendingWriting(client).GET('/admin/question-bank', {
          params: {
            query: {
              skill: 'writing',
              q: q.q || undefined,
              topic: q.topic ?? undefined,
              cefrLevel: q.cefrLevel ?? undefined,
              questionType: q.questionType ?? undefined,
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
      return { topics: [], limits: { maxFileBytes: null } }
    },
    async listJobs() {
      return []
    },
  }
}
