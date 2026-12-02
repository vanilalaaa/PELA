import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useUseCases } from '@/app/useCases'
import { formatDateTime } from '@/core/format'
import { Badge } from '@/core/ui/badge'
import { isJobActive, type ImportJobStatus } from '../application/types'
import { listeningKeys } from './useListeningData'

const TONE: Record<ImportJobStatus, 'warning' | 'success' | 'danger' | 'neutral'> = { queued: 'warning', processing: 'warning', preview_ready: 'success', failed: 'danger', saved: 'neutral', cancelled: 'neutral' }

/** Dải "Bản nhập đang chạy" ở đầu danh sách: Đang xử lý / Sẵn sàng xem trước / Lỗi; bấm để vào đúng bản xem trước (API-31). */
export function ActiveJobs() {
  const { t } = useTranslation()
  const { listening } = useUseCases()
  const jobs = useQuery({
    queryKey: listeningKeys.jobs,
    queryFn: () => listening.catalog.listJobs(),
    refetchInterval: (q) => (q.state.data?.some(isJobActive) ? 3000 : false),
    retry: false,
  })
  const items = jobs.data ?? []
  if (items.length === 0) return null
  return (
    <section aria-label={t('listening.list.jobs.title')} className="mb-4 flex shrink-0 flex-col gap-2 rounded-2xl border border-gray-200 bg-white p-4">
      <h2 className="font-extrabold text-gray-900">{t('listening.list.jobs.title')}</h2>
      <ul className="flex flex-col gap-2">
        {items.map((job) => (
          <li key={job.jobId} className="flex items-center gap-3">
            <Badge tone={TONE[job.status]}>{t(`listening.job.status.${job.status}`)}</Badge>
            <span className="text-gray-700">{t('listening.list.jobs.line', { count: job.clips.length, when: formatDateTime(job.createdAt) })}</span>
            <Link className="ml-auto font-bold text-blue-700 hover:underline" to={`/question-bank/new/listening?job=${job.jobId}`}>
              {t('listening.list.jobs.open')}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
