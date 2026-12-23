import { Star } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { formatDateTime } from '@/core/format'
import { Badge } from '@/core/ui/badge'
import { EmptyState } from '@/core/ui/empty-state'
import type { LearnerActivity } from '../application/types'

/**
 * Hoạt động học gần đây (tối đa 20 mục, mới nhất lên đầu): nhãn theo nguồn (Bài học, Daily Challenge, Weekly Challenge, Writing,
 * bài nghe, Final Test; nguồn lạ thì nhãn chung), tên bài và thứ tự Lesson nếu server trả (API-76), số sao hoặc Đạt / Chưa đạt
 * của Final Test, và thời điểm.
 */
export function LearnerActivityTab({ activity }: { activity: LearnerActivity[] }) {
  const { t } = useTranslation()
  const label = (a: LearnerActivity) =>
    [t(`learners.detail.source.${a.source}`), a.title, a.lessonOrder !== null ? t('learners.detail.lessonOrder', { n: a.lessonOrder }) : null].filter(Boolean).join(' · ')
  if (activity.length === 0) return <EmptyState title={t('learners.detail.activityEmpty')} description={t('learners.detail.activityEmptyBody')} />
  return (
    <ul aria-label={t('learners.detail.tabs.activity')} className="flex flex-col">
      {activity.map((a) => (
        <li key={a.key} className="flex items-center gap-3 border-b border-gray-100 py-3 last:border-b-0">
          <span className="min-w-0 flex-1 truncate font-bold text-gray-900" title={label(a)}>
            {label(a)}
          </span>
          {a.passed !== null ? (
            <Badge tone={a.passed ? 'success' : 'danger'}>{t(a.passed ? 'learners.detail.finalTestPassed' : 'learners.detail.finalTestFailed')}</Badge>
          ) : a.stars > 0 ? (
            <span className="flex items-center gap-1 font-bold whitespace-nowrap text-amber-700">
              <Star aria-hidden="true" size={16} weight="fill" />
              {t('learners.detail.starsEarned', { n: a.stars })}
            </span>
          ) : null}
          <time dateTime={a.occurredAt} className="text-gray-500 whitespace-nowrap">
            {formatDateTime(a.occurredAt)}
          </time>
        </li>
      ))}
    </ul>
  )
}
