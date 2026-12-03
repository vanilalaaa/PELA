import { useTranslation } from 'react-i18next'
import { formatDate, formatNumber } from '@/core/format'
import { Badge } from '@/core/ui/badge'
import type { LearnerReports } from '../application/types'

const TONE = { open: 'warning', actioned: 'danger', dismissed: 'neutral' } as const

function Block({ title, block, extra }: { title: string; block: LearnerReports; extra?: string }) {
  const { t } = useTranslation()
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h3 className="font-display text-body font-extrabold text-gray-900">
        {title}
        <span className="ml-2 font-bold text-gray-500">{extra ?? t('learners.detail.reports.total', { n: formatNumber(block.total) })}</span>
      </h3>
      {block.items.length === 0 ? (
        <p className="text-gray-500">{t('learners.detail.reports.none')}</p>
      ) : (
        <>
          <ul className="flex flex-col">
            {block.items.map((r) => (
              <li key={r.reportId} className="flex items-center gap-3 border-b border-gray-100 py-2.5 last:border-b-0">
                <span className="min-w-0 flex-1 truncate font-bold text-gray-900">{t(`learners.detail.reports.reason.${r.reason}`)}</span>
                <Badge tone={TONE[r.status]}>{t(`learners.detail.reports.status.${r.status}`)}</Badge>
                <time dateTime={r.createdAt} className="text-gray-500 whitespace-nowrap">
                  {formatDate(r.createdAt)}
                </time>
              </li>
            ))}
          </ul>
          {block.total > block.items.length ? <p className="text-caption font-semibold text-gray-500">{t('learners.detail.reports.latest', { shown: block.items.length, total: formatNumber(block.total) })}</p> : null}
        </>
      )}
    </section>
  )
}

/**
 * Lịch sử report của một người học (UC-16 bước 2, ADMIN-FLOW-16): report **về** họ (kèm số đang mở) và report **do** họ gửi;
 * mỗi loại tối đa 10 report gần nhất kèm tổng số (API-42).
 */
export function LearnerReportsPanel({ about, by }: { about: LearnerReports & { openCount: number }; by: LearnerReports }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-6">
      <Block title={t('learners.detail.reports.about')} block={about} extra={t('learners.detail.reports.aboutTotal', { total: formatNumber(about.total), open: formatNumber(about.openCount) })} />
      <Block title={t('learners.detail.reports.by')} block={by} />
    </div>
  )
}
