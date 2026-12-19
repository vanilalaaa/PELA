import { useUseCases } from '@/app/useCases'
import type { ImportJob, ListeningClipDraft } from '../application/types'
import { listeningKeys } from './useListeningData'
import { useJobDraft } from './useJobDraft'

export { AUTOSAVE_MS, type SyncStatus } from './useJobDraft'

/** Bản nháp các bài nghe ở màn xem trước (xem `useJobDraft`). */
export function useClipsDraft(job: ImportJob) {
  const { listening } = useUseCases()
  return useJobDraft<ListeningClipDraft, ImportJob>({
    jobId: job.jobId,
    initial: job.clips.map((c) => c.draft),
    jobKey: listeningKeys.job(job.jobId),
    patch: (jobId, drafts) => listening.import.patchPreview(jobId, drafts),
  })
}
