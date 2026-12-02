import { useQuery } from '@tanstack/react-query'
import type { QueryKey } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { formatDateTime } from '@/core/format'
import { Badge } from '@/core/ui/badge'
import type { ImportJobStatus } from '../application/types'

const TONE: Record<ImportJobStatus, 'warning' | 'success' | 'danger' | 'neutral'> = { queued: 'warning', processing: 'warning', preview_ready: 'success', failed: 'danger', saved: 'neutral', cancelled: 'neutral' }

export interface StripJob {
  jobId: string
  status: ImportJobStatus
  createdAt: string
  /** Số mục trong job (bài nghe hoặc đề). */
  count: number
  /** Còn việc chạy nền (xử lý, hoặc đang tạo audio): danh sách tự làm mới. */
  active: boolean
}

/**
 * Dải "Bản nhập đang chạy" ở đầu danh sách: Đang xử lý / Sẵn sàng xem trước / Lỗi; bấm để vào đúng bản xem trước (API-31).
 * `ns` là nhánh chữ (`<ns>.list.jobs.*`, `<ns>.job.status.*`); `openTo` dựng đường dẫn mở job.
 */
export function JobsStrip({ ns, queryKey, load, openTo }: { ns: string; queryKey: QueryKey; load: () => Promise<StripJob[]>; openTo: (jobId: string) => string }) {
  const { t } = useTranslation()
  const jobs = useQuery({
    queryKey,
    queryFn: load,
    refetchInterval: (q) => (q.state.data && q.state.data.some((j) => j.active) ? 3000 : false),
    retry: false,
  })
  const items = jobs.data ?? []
  if (items.length === 0) return null
  return (
    <section aria-label={t(`${ns}.list.jobs.title`)} className="mb-4 flex shrink-0 flex-col gap-2 rounded-2xl border border-gray-200 bg-white p-4">
      <h2 className="font-extrabold text-gray-900">{t(`${ns}.list.jobs.title`)}</h2>
      <ul className="flex flex-col gap-2">
        {items.map((job) => (
          <li key={job.jobId} className="flex items-center gap-3">
            <Badge tone={TONE[job.status]}>{t(`${ns}.job.status.${job.status}`)}</Badge>
            <span className="text-gray-700">{t(`${ns}.list.jobs.line`, { count: job.count, when: formatDateTime(job.createdAt) })}</span>
            <Link className="ml-auto font-bold text-blue-700 hover:underline" to={openTo(job.jobId)}>
              {t(`${ns}.list.jobs.open`)}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
