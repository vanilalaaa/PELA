import type { PelaClient } from '@pela/api-contract'
import type { FileUploader } from '@/core/application/fileUploader'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { WritingImportPort } from '../application/writingPorts'
import type { QuestionBankItemDetailDto, WritingImportJobDto } from './writingDtos'
import { fromItemDraft, toCreateBody, toSavedItem, toUpdateBody, toWritingJob } from './writingMappers'

/**
 * Hiện thực WritingImportPort theo openapi (PR #45): tệp tải lên bằng URL ký (`FileUploader`, purpose `writing_file`) rồi mới tạo
 * job. `cancel` và xử lý lại cả job chỉ trả trạng thái rút gọn nên đọc lại job sau đó. Mock dùng chính repository này, chỉ khác
 * `fetch` và `FileUploader`.
 */
export function createApiWritingImportRepository(client: PelaClient, uploader: FileUploader): WritingImportPort {
  const getJob = async (jobId: string) => toWritingJob((await sendRequired(() => client.GET('/admin/imports/{jobId}', { params: { path: { jobId } } }))) as WritingImportJobDto)
  return {
    async uploadImport(file) {
      const { objectPath, fileName } = await uploader.upload(file, 'writing_file')
      // 202 với `kind = writing_file` là `WritingImportJob` (openapi oneOf), thường ở trạng thái `queued`.
      const created = await sendRequired(() => client.POST('/admin/imports', { body: { kind: 'writing_file', objectPath, fileName } }))
      return toWritingJob(created as WritingImportJobDto)
    },
    getImport: getJob,
    async patchPreview(jobId, items) {
      const data = await sendRequired(() => client.PATCH('/admin/imports/{jobId}/preview', { params: { path: { jobId } }, body: { items: items.map(fromItemDraft) } }))
      return toWritingJob(data as WritingImportJobDto)
    },
    async reprocess(jobId, itemIndex) {
      if (itemIndex === null) {
        await sendRequired(() => client.POST('/admin/imports/{jobId}/reprocess', { params: { path: { jobId } } }))
        return getJob(jobId)
      }
      const data = await sendRequired(() => client.POST('/admin/imports/{jobId}/reprocess', { params: { path: { jobId } }, body: { itemIndex } }))
      return toWritingJob(data as unknown as WritingImportJobDto)
    },
    async cancel(jobId) {
      await sendRequired(() => client.POST('/admin/imports/{jobId}/cancel', { params: { path: { jobId } } }))
      return getJob(jobId)
    },
    async save(jobId) {
      const out = await sendRequired(() => client.POST('/admin/imports/{jobId}/save', { params: { path: { jobId } } }))
      return { jobId: out.jobId, itemIds: out.itemIds ?? [] }
    },
    async getItem(itemId) {
      return toSavedItem(await sendRequired(() => client.GET('/admin/question-bank/{itemId}', { params: { path: { itemId } } })))
    },
    async updateItem(itemId, input) {
      return toSavedItem(await sendRequired(() => client.PATCH('/admin/question-bank/{itemId}', { params: { path: { itemId } }, body: toUpdateBody(input) })))
    },
    async retireItem(itemId) {
      return toSavedItem((await sendRequired(() => client.POST('/admin/question-bank/{itemId}/retire', { params: { path: { itemId } } }))) as QuestionBankItemDetailDto)
    },
    async createItem(input) {
      const out = await sendRequired(() => client.POST('/admin/question-bank', { body: toCreateBody(input) }))
      return { item: toSavedItem(out.item), duplicates: out.duplicates.map((d) => ({ itemId: d.itemId, similarity: d.similarity })) }
    },
  }
}
