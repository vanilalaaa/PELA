import { useTranslation } from 'react-i18next'
import { formatDate } from '@/core/format'
import { Badge } from '@/core/ui/badge'
import type { Learner } from '../application/types'

const TONE = { active: 'success', suspended: 'danger', pending_deletion: 'warning' } as const

/**
 * Trạng thái của một tài khoản đúng như server trả (UC-16 A2: không tự suy từ ngày hết hạn).
 * Đang bị đình chỉ kèm "Đến dd/mm/yyyy" hoặc "Vĩnh viễn"; Chờ xóa kèm "Xóa vĩnh viễn ngày dd/mm/yyyy" (BR-33).
 */
export function LearnerStatusCell({ learner }: { learner: Pick<Learner, 'status' | 'suspendedUntil' | 'deletionScheduledAt'> }) {
  const { t } = useTranslation()
  let detail: string | null = null
  if (learner.status === 'suspended') detail = learner.suspendedUntil ? t('learners.status.until', { date: formatDate(learner.suspendedUntil) }) : t('learners.status.permanent')
  else if (learner.status === 'pending_deletion' && learner.deletionScheduledAt) detail = t('learners.status.deleteOn', { date: formatDate(learner.deletionScheduledAt) })
  return (
    <span className="flex flex-col items-start gap-0.5">
      <Badge tone={TONE[learner.status]}>{t(`learners.status.${learner.status}`)}</Badge>
      {detail ? <span className="text-caption font-semibold whitespace-nowrap text-gray-500">{detail}</span> : null}
    </span>
  )
}
