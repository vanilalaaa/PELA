import type { PelaClient } from '@pela/api-contract'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { CatalogCapabilities, ListeningCatalogPort } from '../application/ports'
import type { ImportJob } from '../application/types'
import { toListItem } from './listeningMappers'
import type { ListeningListQueryDto, ListeningRowDto } from './pendingContracts'

/** Trạng thái job còn hiện ở dải "Bản nhập đang chạy". */
const OPEN_JOB_STATUSES = ['queued', 'processing', 'preview_ready', 'failed'] as const

/** Chế độ API thật hiện nay (PR #45): API-77 chưa có nên không sắp xếp, không đổi thứ tự, không kiểm lại từng bài. */
export const API_LISTENING_CAPABILITIES: CatalogCapabilities = { options: true, jobs: true, reorder: false, listExtras: false, clipReprocess: false }

/**
 * Catalog Listening theo openapi: danh sách `GET /admin/question-bank?skill=listening`, giọng / topic / giới hạn
 * `GET /admin/listening/options` (API-30), dải job `GET /admin/imports?kind=listening_csv` (API-31), đổi thứ tự
 * `PATCH /admin/listening/clips/order` (API-26, chỉ bật khi danh sách có `orderIndex`). Mock truyền `capabilities` đầy đủ vì server
 * giả trả thêm các trường của API-77.
 */
export function createApiListeningCatalogRepository(client: PelaClient, capabilities: CatalogCapabilities = API_LISTENING_CAPABILITIES): ListeningCatalogPort {
  return {
    capabilities,
    async listClips(q) {
      const query: ListeningListQueryDto = {
        skill: 'listening',
        q: q.q || undefined,
        topic: q.topic ?? undefined,
        cefrLevel: (q.cefrLevel ?? undefined) as ListeningListQueryDto['cefrLevel'],
        // openapi: `active | retired`; domain gọi bài đang dùng là `published`.
        status: q.status === 'published' ? 'active' : (q.status ?? undefined),
        page: q.page,
        limit: q.pageSize,
        // PENDING API-77
        ...(capabilities.listExtras && q.sort ? { sort: `${q.sort.field}:${q.sort.dir}` } : {}),
      }
      const data = await sendRequired(() => client.GET('/admin/question-bank', { params: { query } }))
      return { items: data.items.map((r) => toListItem(r as ListeningRowDto)), total: data.total }
    },
    async getOptions() {
      const data = await sendRequired(() => client.GET('/admin/listening/options'))
      return { voices: [...data.voices], topics: [...data.topics], limits: { maxSpeakers: data.limits.maxSpeakers, maxTranscriptChars: data.limits.maxTranscriptChars, maxCsvBytes: data.limits.maxCsvBytes } }
    },
    async listJobs(): Promise<ImportJob[]> {
      const data = await sendRequired(() =>
        client.GET('/admin/imports', {
          params: { query: { kind: 'listening_csv', status: [...OPEN_JOB_STATUSES], sort: 'createdAt:desc', limit: 20 } },
          querySerializer: { array: { style: 'form', explode: false } },
        }),
      )
      return data.items.map((j) => ({ jobId: j.jobId, status: j.status, attempts: j.attempts, error: j.error ?? null, createdAt: j.createdAt, finishedAt: j.finishedAt ?? null, clips: [], clipCount: j.itemCount, issues: [] }))
    },
    async reorder(topic, cefrLevel, clipIds) {
      await sendRequired(() => client.PATCH('/admin/listening/clips/order', { body: { topic, cefrLevel: cefrLevel as 'A1', clipIds } }))
    },
  }
}
