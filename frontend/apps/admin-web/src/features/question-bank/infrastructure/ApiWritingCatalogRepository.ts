import type { PelaClient } from '@pela/api-contract'
import { WRITING_QUESTION_TYPES, type WritingQuestionType } from '@pela/domain'
import { toSortParam } from '@/core/application/sortContract'
import { sendRequired } from '@/core/infrastructure/http/send'
import { WRITING_SORT_FIELDS } from '../application/listSort'
import type { WritingCatalogPort } from '../application/writingPorts'
import type { QuestionBankListQueryDto } from './writingDtos'
import { summaryToWritingJob, toListItem } from './writingMappers'

/** Loại bài trong enum `taskType` của openapi; giá trị khác không gửi. */
const writingTaskType = (v: string | null): WritingQuestionType | undefined =>
  v && (WRITING_QUESTION_TYPES as readonly string[]).includes(v) ? (v as WritingQuestionType) : undefined

/** Trạng thái của job còn hiện ở dải "Bản nhập đang chạy" (chưa lưu, chưa hủy). */
const OPEN_JOB_STATUSES = ['queued', 'processing', 'preview_ready', 'failed'] as const

/**
 * Catalog Writing theo openapi (PR #45): danh sách `GET /admin/question-bank?skill=writing`, topic và giới hạn tệp
 * `GET /admin/listening/options` (API-30, topic dùng chung), dải job `GET /admin/imports?kind=writing_file` (API-31), nhập thủ công
 * `POST /admin/question-bank` (API-37). Lọc loại bài và sắp xếp (API-77, PR #48) bật mặc định; `listFilters: false` để tắt.
 */
export function createApiWritingCatalogRepository(client: PelaClient, options: { listFilters: boolean } = { listFilters: true }): WritingCatalogPort {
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
        // Lọc loại bài và sắp xếp (API-77): chỉ giá trị có trong enum openapi.
        ...(options.listFilters ? { taskType: writingTaskType(q.questionType), sort: toSortParam(q.sort, WRITING_SORT_FIELDS) } : {}),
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
