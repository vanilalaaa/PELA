import { useUseCases } from '@/app/useCases'
import type { WritingItemDraft, WritingJob } from '../application/writingTypes'
import { useJobDraft } from './useJobDraft'
import { writingKeys } from './useWritingData'

/** Bản nháp các thẻ đề ở màn xem trước (xem `useJobDraft`): `PATCH …/preview` gửi cả danh sách thẻ. */
export function useWritingDraft(job: WritingJob) {
  const { writing } = useUseCases()
  return useJobDraft<WritingItemDraft, WritingJob>({
    jobId: job.jobId,
    initial: job.items,
    jobKey: writingKeys.job(job.jobId),
    patch: (jobId, drafts) => writing.import.patchPreview(jobId, drafts),
  })
}
