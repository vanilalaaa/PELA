import { useUseCases } from '@/app/useCases'
import type { WritingItemDraft, WritingJob } from '../application/writingTypes'
import { useJobDraft } from './useJobDraft'
import { writingKeys } from './useWritingData'

const sameDuplicates = (a: WritingItemDraft['duplicates'], b: WritingItemDraft['duplicates']) => a.length === b.length && a.every((d, i) => d.itemId === b[i]!.itemId && d.similarity === b[i]!.similarity)

/**
 * Đề trùng do server tính theo nội dung đã lưu: lấy từ phản hồi PATCH cho thẻ cùng vị trí và cùng nội dung với bản nháp.
 * Thẻ vừa được gõ tiếp (nội dung đã khác bản server vừa trả) giữ nguyên trạng thái ẩn cho tới lần lưu kế.
 */
export function mergeServerDuplicates(job: WritingJob, current: WritingItemDraft[]): WritingItemDraft[] | null {
  let changed = false
  const next = current.map((d, i) => {
    const server = job.items[i]
    if (!server || server.text !== d.text || sameDuplicates(server.duplicates, d.duplicates)) return d
    changed = true
    return { ...d, duplicates: server.duplicates }
  })
  return changed ? next : null
}

/** Bản nháp các thẻ đề ở màn xem trước (xem `useJobDraft`): `PATCH …/preview` gửi cả danh sách thẻ. */
export function useWritingDraft(job: WritingJob) {
  const { writing } = useUseCases()
  return useJobDraft<WritingItemDraft, WritingJob>({
    jobId: job.jobId,
    initial: job.items,
    jobKey: writingKeys.job(job.jobId),
    patch: (jobId, drafts) => writing.import.patchPreview(jobId, drafts),
    onSynced: mergeServerDuplicates,
  })
}
