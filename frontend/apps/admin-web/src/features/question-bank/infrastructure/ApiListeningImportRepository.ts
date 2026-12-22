import type { PelaClient } from '@pela/api-contract'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { ListeningImportPort } from '../application/ports'
import { fromClipDraft, toImportJob, toLine, toSavedClip, type ImportJobDto } from './listeningMappers'
import { pending } from './pendingContracts'

/**
 * Hiện thực ListeningImportPort qua `createPelaClient`. Endpoint có trong openapi gọi theo openapi; reprocess và cancel
 * theo Bảng 6.13 (kiểu tạm ở pendingContracts.ts). Mock dùng chính repository này, chỉ khác `fetch` (mock/mockListeningServer.ts).
 */
export function createApiListeningImportRepository(client: PelaClient): ListeningImportPort {
  const job = (dto: unknown) => toImportJob(dto as ImportJobDto)
  return {
    async uploadImport(file) {
      const dto = await sendRequired(() =>
        client.POST('/admin/imports', {
          body: { kind: 'listening_csv', file: file as unknown as string },
          bodySerializer: () => {
            const form = new FormData()
            form.set('kind', 'listening_csv')
            form.set('file', file, file.name)
            return form
          },
        }),
      )
      return job(dto)
    },
    async getImport(jobId) {
      return job(await sendRequired(() => client.GET('/admin/imports/{jobId}', { params: { path: { jobId } } })))
    },
    async patchPreview(jobId, clips) {
      return job(await sendRequired(() => client.PATCH('/admin/imports/{jobId}/preview', { params: { path: { jobId } }, body: { clips: clips.map(fromClipDraft) } })))
    },
    async reprocess(jobId, clipIndex) {
      return job(await sendRequired(() => pending(client).POST('/admin/imports/{jobId}/reprocess', { params: { path: { jobId } }, body: { clipIndex } })))
    },
    async cancel(jobId) {
      return job(await sendRequired(() => pending(client).POST('/admin/imports/{jobId}/cancel', { params: { path: { jobId } } })))
    },
    async generateAudio(jobId, clipIndex) {
      return sendRequired(() => client.POST('/admin/imports/{jobId}/clips/{clipIndex}/tts', { params: { path: { jobId, clipIndex } } }))
    },
    async save(jobId) {
      const saved = await sendRequired(() => client.POST('/admin/imports/{jobId}/save', { params: { path: { jobId } } }))
      return { jobId: saved.jobId, clipIds: saved.clipIds ?? [] }
    },
    async downloadTemplate() {
      return sendRequired(() => client.GET('/admin/imports/templates/listening', { parseAs: 'text' }))
    },
    async getClip(clipId) {
      return toSavedClip(await sendRequired(() => client.GET('/admin/listening/clips/{clipId}', { params: { path: { clipId } } })))
    },
    async updateClip(clipId, update) {
      return toSavedClip(await sendRequired(() => client.PATCH('/admin/listening/clips/{clipId}', { params: { path: { clipId } }, body: update })))
    },
    async previewClipAudio(clipId, voices, lines) {
      return sendRequired(() =>
        client.POST('/admin/listening/clips/{clipId}/tts', { params: { path: { clipId } }, body: { voices, lines: lines.map((l) => toLine({ ...l, row: null })) } }),
      )
    },
    async retireClip(clipId) {
      return toSavedClip(await sendRequired(() => client.POST('/admin/listening/clips/{clipId}/retire', { params: { path: { clipId } } })))
    },
  }
}

