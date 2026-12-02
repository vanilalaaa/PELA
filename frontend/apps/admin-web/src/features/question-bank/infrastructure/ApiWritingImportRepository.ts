import type { PelaClient } from '@pela/api-contract'
import type { FileUploader } from '@/core/application/fileUploader'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { WritingImportPort } from '../application/writingPorts'
import { pendingWriting } from './pendingContracts'
import { fromItemDraft, fromItemInput, toSavedItem, toWritingJob } from './writingMappers'

/**
 * Hiện thực WritingImportPort qua `createPelaClient` theo Bảng 6.13 (kiểu tạm ở pendingContracts.ts). Tệp tải lên signed URL
 * bằng `FileUploader` rồi mới tạo job. Mock dùng chính repository này, chỉ khác `fetch` và `FileUploader`.
 */
export function createApiWritingImportRepository(client: PelaClient, uploader: FileUploader): WritingImportPort {
  const api = pendingWriting(client)
  return {
    async uploadImport(file) {
      const { objectPath, fileName } = await uploader.upload(file, 'writing_import')
      return toWritingJob(await sendRequired(() => api.POST('/admin/imports', { body: { kind: 'writing_file', objectPath, fileName } })))
    },
    async getImport(jobId) {
      return toWritingJob(await sendRequired(() => api.GET('/admin/imports/{jobId}', { params: { path: { jobId } } })))
    },
    async patchPreview(jobId, items) {
      return toWritingJob(await sendRequired(() => api.PATCH('/admin/imports/{jobId}/preview', { params: { path: { jobId } }, body: { items: items.map(fromItemDraft) } })))
    },
    async reprocess(jobId, itemIndex) {
      return toWritingJob(await sendRequired(() => api.POST('/admin/imports/{jobId}/reprocess', { params: { path: { jobId } }, body: { itemIndex } })))
    },
    async cancel(jobId) {
      return toWritingJob(await sendRequired(() => api.POST('/admin/imports/{jobId}/cancel', { params: { path: { jobId } } })))
    },
    async save(jobId) {
      return sendRequired(() => api.POST('/admin/imports/{jobId}/save', { params: { path: { jobId } } }))
    },
    async getItem(itemId) {
      return toSavedItem(await sendRequired(() => api.GET('/admin/question-bank/{itemId}', { params: { path: { itemId } } })))
    },
    async updateItem(itemId, input) {
      return toSavedItem(await sendRequired(() => api.PATCH('/admin/question-bank/{itemId}', { params: { path: { itemId } }, body: fromItemInput(input) })))
    },
    async retireItem(itemId) {
      return toSavedItem(await sendRequired(() => api.POST('/admin/question-bank/{itemId}/retire', { params: { path: { itemId } } })))
    },
    async createItem(input) {
      return toSavedItem(await sendRequired(() => api.POST('/admin/question-bank', { body: fromItemInput(input) })))
    },
  }
}
