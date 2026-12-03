import { useUseCases } from '@/app/useCases'
import { isJobActive } from '../application/types'
import { JobsStrip } from './JobsStrip'
import { listeningKeys } from './useListeningData'

/** Dải job nhập Listening (API-31). */
export function ActiveJobs() {
  const { listening } = useUseCases()
  return (
    <JobsStrip
      ns="listening"
      queryKey={listeningKeys.jobs}
      load={async () => (await listening.catalog.listJobs()).map((j) => ({ jobId: j.jobId, status: j.status, createdAt: j.createdAt, count: j.clips.length, active: isJobActive(j) }))}
      openTo={(id) => `/question-bank/new/listening?job=${id}`}
    />
  )
}
