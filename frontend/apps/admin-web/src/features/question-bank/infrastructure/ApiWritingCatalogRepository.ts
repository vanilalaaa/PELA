import type { PelaClient } from '@pela/api-contract'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { WritingCatalogPort } from '../application/writingPorts'
import type { QuestionBankListQueryDto } from './writingDtos'
import { summaryToWritingJob, toListItem } from './writingMappers'

/** Trạng thái của job còn hiện ở dải "Bản nhập đang chạy" (chưa lưu, chưa hủy). */
const OPEN_JOB_STATUSES = ['queued', 'processing', 'preview_ready', 'failed'] as const

/**
 * Catalog Writing theo openapi (PR #45): danh sách `GET /admin/question-bank?skill=writing`, topic và giới hạn tệp
 * `GET /admin/listening/options` (API-30, topic dùng chung), dải job `GET /admin/imports?kind=writing_file` (API-31), nhập thủ công
 * `POST /admin/question-bank` (API-37). `listFilters` (lọc loại bài, sắp xếp: API-77) chỉ bật khi server nhận các tham số đó.
 */
export function createApiWritingCatalogRepository(client: PelaClient, options: { listFilters: boolean } = { listFilters: false }): WritingCatalogPort {
  return {
    capabilities: { options: true, jobs: true, manualEntry: true, listFilters: options.listFilters },
    async listItems(q) {
      const query: QuestionBankListQueryDto = {
        skill: 'writing',
        q: q.q || undefined,
        topic: q.topic ?? undefined,
        cefrLevel: (q.cefrLevel ?? undefined) as QuestionBankListQueryDto['cefrLevel'],
        status: q.status ?? undefined,
        page: q.page,
        limit: q.pageSize,
        // PENDING API-77: chỉ gửi khi server nhận.
        ...(options.listFilters ? { taskType: q.questionType ?? undefined, sort: q.sort ? `${q.sort.field}:${q.sort.dir}` : undefined } : {}),
      }
      const data = await sendRequired(() => client.GET('/admin/question-bank', { params: { query } }))
      return { items: data.items.map(toListItem), total: data.total }
    },
    async getOptions() {
      const data = await sendRequired(() => client.GET('/admin/listening/options'))
      return { topics: [...data.topics], limits: { maxFileBytes: data.limits.maxFileBytes } }
    },
    async listJobs() {
      // openapi: `status` là mảng kiểu form, `explode: false` → `status=queued,processing,…` (openapi-fetch mặc định tách thành nhiều tham số).
      const data = await sendRequired(() =>
        client.GET('/admin/imports', {
          params: { query: { kind: 'writing_file', status: [...OPEN_JOB_STATUSES], sort: 'createdAt:desc', limit: 20 } },
          querySerializer: { array: { style: 'form', explode: false } },
        }),
      )
      return data.items.map(summaryToWritingJob)
    },
  }
}
