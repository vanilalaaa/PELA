import { useTranslation } from 'react-i18next'
import { formatDate } from '@/core/format'
import { Avatar } from '@/core/ui/avatar'
import { Badge } from '@/core/ui/badge'
import type { ReportPerson, ReportTarget, UserReport } from '../application/types'

/** Một người trong dòng: avatar và tên; tài khoản đã xóa hẳn (tên null) ghi "Tài khoản đã bị xóa". */
export function ReportPersonCell({ person }: { person: ReportPerson }) {
  const { t } = useTranslation()
  return (
    <span className="flex items-center gap-3">
      <Avatar name={person.fullName} src={person.avatarUrl} />
      {person.fullName ? <span className="truncate font-bold">{person.fullName}</span> : <span className="truncate font-semibold text-gray-500 italic">{t('reports.user.targetDeleted')}</span>}
    </span>
  )
}

/**
 * Dòng phụ về trạng thái hiện tại của người bị report; null khi tài khoản đang hoạt động hoặc đã xóa. Đúng giá trị server trả, không
 * suy từ ngày; server không trả ngày hết hạn (API-74) thì chỉ ghi "Đang bị đình chỉ".
 */
export function useTargetNotice(target: ReportTarget): string | null {
  const { t } = useTranslation()
  if (target.status === 'suspended') {
    if (target.suspendedUntil === undefined) return t('reports.user.targetSuspended')
    return target.suspendedUntil ? t('reports.user.targetSuspendedUntil', { date: formatDate(target.suspendedUntil) }) : t('reports.user.targetSuspendedPermanent')
  }
  if (target.status === 'pending_deletion') return t('reports.user.targetPendingDeletion')
  return null
}

/** Cột "Người bị report": tên và, nếu có, trạng thái hiện tại (đang bị đình chỉ, chờ xóa). */
export function ReportTargetCell({ target }: { target: ReportTarget }) {
  const { t } = useTranslation()
  const notice = useTargetNotice(target)
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={target.fullName} src={target.avatarUrl} />
      <span className="flex min-w-0 flex-col">
        {target.fullName ? <span className="truncate font-bold">{target.fullName}</span> : <span className="truncate font-semibold text-gray-500 italic">{t('reports.user.targetDeleted')}</span>}
        {notice ? <span className={target.status === 'suspended' ? 'truncate text-caption font-bold text-coral-700' : 'truncate text-caption font-bold text-amber-700'}>{notice}</span> : null}
      </span>
    </span>
  )
}

/** Cột "Kết quả xử lý" của report đã đóng: đình chỉ N ngày / vĩnh viễn, đã bỏ qua, hoặc tự đóng do tài khoản đã xóa (UC-29 E1). */
export function ReportResultBadge({ report }: { report: Pick<UserReport, 'action' | 'banDays' | 'target'> }) {
  const { t } = useTranslation()
  if (report.action === 'ban_temporary') return <Badge tone="danger">{t('reports.user.result.ban', { days: report.banDays ?? 0 })}</Badge>
  if (report.action === 'ban_permanent') return <Badge tone="danger">{t('reports.user.result.banPermanent')}</Badge>
  if (report.target.status === 'deleted') return <Badge tone="neutral">{t('reports.user.result.autoClosed')}</Badge>
  return <Badge tone="neutral">{t('reports.user.result.dismissed')}</Badge>
}
