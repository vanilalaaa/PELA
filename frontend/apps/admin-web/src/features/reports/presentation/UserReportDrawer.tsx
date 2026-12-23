import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { formatDateTime } from '@/core/format'
import { Avatar } from '@/core/ui/avatar'
import { Badge } from '@/core/ui/badge'
import { Button } from '@/core/ui/button'
import { Drawer } from '@/core/ui/drawer'
import { EmptyState } from '@/core/ui/empty-state'
import { ErrorState } from '@/core/ui/error-state'
import { Skeleton } from '@/core/ui/skeleton'
import { canBanReport, canIgnoreReport, canViewTargetAccount, needsTargetLookup } from '../application/reportActions'
import { mapReportError } from '../application/reportErrors'
import type { UserReport } from '../application/types'
import { ReportResultBadge, useTargetNotice } from './ReportTargetCell'
import { useTargetAccount, useUserReport } from './useReportsData'

const STATUS_TONE = { open: 'warning', actioned: 'danger', dismissed: 'neutral' } as const

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-gray-100 py-3">
      <dt className="text-gray-500">{label}</dt>
      <dd className="min-w-0 text-right font-bold text-gray-900">{children}</dd>
    </div>
  )
}

function Content({ report, onBan, onIgnore }: { report: UserReport; onBan: (r: UserReport) => void; onIgnore: (r: UserReport) => void }) {
  const { t } = useTranslation()
  // API-74: report không kèm ngày hết hạn đình chỉ thì lấy từ chi tiết tài khoản; chưa có thì ghi "Đang bị đình chỉ".
  const lookup = useTargetAccount(report.target.userId, needsTargetLookup(report.target))
  const target = lookup.data && lookup.data.status === 'suspended' ? { ...report.target, suspendedUntil: lookup.data.suspendedUntil } : report.target
  const notice = useTargetNotice(target)
  const closed = report.status !== 'open'
  return (
    <>
      <section aria-label={t('reports.drawer.target')} className="flex items-center gap-3 rounded-2xl bg-blue-50 p-3.5">
        <Avatar name={report.target.fullName} src={report.target.avatarUrl} className="size-12" />
        <div className="min-w-0 flex-1">
          {report.target.fullName ? <p className="truncate font-extrabold text-gray-900">{report.target.fullName}</p> : <p className="truncate font-semibold text-gray-500 italic">{t('reports.user.targetDeleted')}</p>}
          <p className="text-caption font-semibold text-gray-500">
            {t('reports.drawer.target')}
            {report.status === 'open' ? ` · ${t('reports.drawer.openAbout', { count: report.openReportsAboutTarget })}` : ''}
          </p>
          {notice && closed ? <p className={report.target.status === 'suspended' ? 'text-caption font-bold text-coral-700' : 'text-caption font-bold text-amber-700'}>{notice}</p> : null}
        </div>
        {canViewTargetAccount(report) ? (
          <Button asChild variant="ghost" size="sm">
            <Link to={`/learners/${report.target.userId}`}>{t('reports.user.viewAccount')}</Link>
          </Button>
        ) : null}
      </section>
      <dl className="mt-2">
        <Row label={t('reports.drawer.reporter')}>{report.reporter.fullName ?? t('reports.user.targetDeleted')}</Row>
        <Row label={t('reports.drawer.sent')}>{formatDateTime(report.createdAt)}</Row>
        <Row label={t('reports.drawer.reason')}>{t(`reports.reasons.${report.reason}`)}</Row>
        {closed ? <Row label={t('reports.drawer.result')}><ReportResultBadge report={report} /></Row> : null}
        {closed && report.resolvedAt ? <Row label={t('reports.drawer.resolvedAt')}>{formatDateTime(report.resolvedAt)}</Row> : null}
      </dl>
      {report.note ? (
        <figure className="mt-4 rounded-2xl border border-gray-200 p-4">
          <figcaption className="mb-1 text-caption font-bold text-gray-500">{t('reports.drawer.note')}</figcaption>
          <blockquote className="font-semibold text-gray-900">{report.note}</blockquote>
        </figure>
      ) : null}
      {report.status === 'open' ? (
        <div className="mt-6 flex items-center justify-between gap-4">
          {/* Người bị report đang bị đình chỉ hoặc chờ xóa: chữ trạng thái thay cho nút Đình chỉ (không đình chỉ chồng); không phải nút, không focus được. */}
          {!canBanReport(report) && notice ? <p className={report.target.status === 'suspended' ? 'font-bold text-coral-700' : 'font-bold text-amber-700'}>{notice}</p> : <span />}
          <div className="flex gap-2.5">
            {canIgnoreReport(report) ? (
              <Button variant="secondary" onClick={() => onIgnore(report)}>
                {t('reports.drawer.ignore')}
              </Button>
            ) : null}
            {canBanReport(report) ? (
              <Button variant="destructive-soft" onClick={() => onBan(report)}>
                {t('reports.drawer.suspend')}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  )
}

/**
 * Drawer chi tiết một report người dùng (UC-29 bước 2, Admin.Moderation.UserReports), mở theo `?report=`. Hiện người bị report
 * (kèm số report đang mở về họ và "Xem tài khoản"), người report, ngày gửi, lý do, ghi chú và kết quả nếu đã xử lý.
 * Hành động chỉ cho report còn mở: Bỏ qua, và Đình chỉ khi người bị report đang hoạt động (luật ở `reportActions`).
 */
export function UserReportDrawer({ reportId, onClose, onBan, onIgnore }: { reportId: string | null; onClose: () => void; onBan: (r: UserReport) => void; onIgnore: (r: UserReport) => void }) {
  const { t } = useTranslation()
  const detail = useUserReport(reportId)
  const report = detail.data
  return (
    <Drawer
      open={reportId !== null}
      onOpenChange={(next) => !next && onClose()}
      title={t('reports.drawer.title')}
      description={t('reports.drawer.description')}
      badge={report ? <Badge tone={STATUS_TONE[report.status]}>{t(`reports.drawer.status.${report.status}`)}</Badge> : undefined}
    >
      {detail.isError ? (
        mapReportError(detail.error).kind === 'notFound' ? (
          <EmptyState title={t('reports.drawer.notFound')} description={t('reports.drawer.notFoundBody')} />
        ) : (
          <ErrorState onRetry={() => void detail.refetch()} retrying={detail.isFetching} />
        )
      ) : report ? (
        <Content report={report} onBan={onBan} onIgnore={onIgnore} />
      ) : (
        <div aria-busy="true" aria-label={t('common.loading')} className="flex flex-col gap-3">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
        </div>
      )}
    </Drawer>
  )
}
