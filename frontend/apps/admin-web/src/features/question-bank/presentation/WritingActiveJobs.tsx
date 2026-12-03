import { useUseCases } from '@/app/useCases'
import { isWritingJobActive } from '../application/writingTypes'
import { JobsStrip } from './JobsStrip'
import { writingKeys } from './useWritingData'

/** Dải job nhập Writing (API-31). */
export function WritingActiveJobs() {
  const { writing } = useUseCases()
  return (
    <JobsStrip
      ns="writing"
      queryKey={writingKeys.jobs}
      load={async () => (await writing.catalog.listJobs()).map((j) => ({ jobId: j.jobId, status: j.status, createdAt: j.createdAt, count: j.items.length, active: isWritingJobActive(j) }))}
      openTo={(id) => `/question-bank/new/writing?job=${id}`}
    />
  )
}
