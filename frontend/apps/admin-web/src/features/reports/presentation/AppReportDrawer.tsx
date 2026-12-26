import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { formatDateTime } from '@/core/format'
import { Badge } from '@/core/ui/badge'
import { Button } from '@/core/ui/button'
import { Drawer } from '@/core/ui/drawer'
import { EmptyState } from '@/core/ui/empty-state'
import { ErrorState } from '@/core/ui/error-state'
import { Skeleton } from '@/core/ui/skeleton'
import { appVersionText, isOpenAppReport, relatedItemPath } from '../application/reportActions'
import { mapReportError } from '../application/reportErrors'
import type { AppReport } from '../application/types'
import { useAppReport } from './useReportsData'

const STATUS_TONE = { open: 'warning', resolved: 'success', dismissed: 'neutral' } as const

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-gray-100 py-3">
      <dt className="shrink-0 text-gray-500">{label}</dt>
      <dd className="min-w-0 text-right font-bold break-words text-gray-900">{children}</dd>
    </div>
  )
}

function Content({ report, onResolve, onDismiss }: { report: AppReport; onResolve: (r: AppReport) => void; onDismiss: (r: AppReport) => void }) {
  const { t } = useTranslation()
  const relatedPath = relatedItemPath(report.related)
  const { context } = report
  return (
    <>
      <figure className="rounded-2xl border border-gray-200 p-4">
        <figcaption className="mb-1 text-caption font-bold text-gray-500">{t(`reports.app.categories.${report.category}`)}</figcaption>
        <blockquote className="font-semibold whitespace-pre-wrap text-gray-900">{report.message}</blockquote>
      </figure>
      <dl className="mt-2">
        <Row label={t('reports.app.drawer.reporter')}>{report.reporter?.fullName ?? t('reports.app.reporterDeleted')}</Row>
        <Row label={t('reports.app.drawer.sent')}>{formatDateTime(report.createdAt)}</Row>
        <Row label={t('reports.app.drawer.source')}>{t(`reports.app.sources.${report.source}`)}</Row>
        <Row label={t('reports.app.drawer.screen')}>{context.screen}</Row>
        <Row label={t('reports.app.drawer.device')}>{`${context.device} · ${context.os}`}</Row>
        <Row label={t('reports.app.drawer.appVersion')}>{appVersionText(context) ?? <span className="text-gray-500">{t('reports.app.noScreen')}</span>}</Row>
        {report.status !== 'open' && report.resolvedAt ? <Row label={t('reports.app.drawer.resolvedAt')}>{formatDateTime(report.resolvedAt)}</Row> : null}
        {report.status === 'resolved' ? <Row label={t('reports.app.drawer.resolutionNote')}>{report.resolutionNote ?? t('reports.app.drawer.noNote')}</Row> : null}
      </dl>
      {report.related ? (
        <section aria-label={t('reports.app.drawer.related')} className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-blue-50 p-3.5">
          <div className="min-w-0">
            <p className="text-caption font-bold text-gray-500">{t('reports.app.drawer.related')}</p>
            <p className="truncate font-bold text-gray-900">{report.related.title ?? t('reports.app.drawer.relatedUntitled')}</p>
          </div>
          {relatedPath ? (
            <Button asChild variant="secondary" size="sm">
              <Link to={relatedPath}>{t('reports.app.drawer.openQuestionBank')}</Link>
            </Button>
          ) : null}
        </section>
      ) : null}
      {report.screenshot ? (
        <figure className="mt-4">
          <figcaption className="mb-1.5 text-caption font-bold text-gray-500">{t('reports.app.drawer.screenshot')}</figcaption>
          <img src={report.screenshot.url} alt={t('reports.app.drawer.screenshotAlt')} className="max-h-80 w-full rounded-2xl border border-gray-200 object-contain" />
        </figure>
      ) : report.status !== 'open' ? (
        // DI-7: ảnh chụp (nếu có) bị xóa khi đóng; openapi không cho biết báo lỗi từng có ảnh hay không nên nói chung.
        <p className="mt-4 rounded-2xl bg-gray-50 p-3.5 text-center font-semibold text-gray-500">{t('reports.app.drawer.screenshotRemoved')}</p>
      ) : null}
      {isOpenAppReport(report) ? (
        <div className="mt-6 flex justify-end gap-2.5">
          <Button variant="secondary" onClick={() => onDismiss(report)}>
            {t('reports.app.drawer.dismiss')}
          </Button>
          <Button onClick={() => onResolve(report)}>{t('reports.app.drawer.resolve')}</Button>
        </div>
      ) : null}
    </>
  )
}

/** Drawer chi tiết một báo lỗi ứng dụng (UC-31, Admin.Moderation.AppReports), mở theo `?report=`. Hành động chỉ cho báo lỗi còn mở: Bỏ qua, Xử lý xong. */
export function AppReportDrawer({ reportId, onClose, onResolve, onDismiss }: { reportId: string | null; onClose: () => void; onResolve: (r: AppReport) => void; onDismiss: (r: AppReport) => void }) {
  const { t } = useTranslation()
  const detail = useAppReport(reportId)
  const report = detail.data
  return (
    <Drawer
      open={reportId !== null}
      onOpenChange={(next) => !next && onClose()}
      title={t('reports.app.drawer.title')}
      description={t('reports.app.drawer.description')}
      badge={report ? <Badge tone={STATUS_TONE[report.status]}>{t(`reports.app.status.${report.status}`)}</Badge> : undefined}
    >
      {detail.isError ? (
        mapReportError(detail.error).kind === 'notFound' ? (
          <EmptyState title={t('reports.drawer.notFound')} description={t('reports.drawer.notFoundBody')} />
        ) : (
          <ErrorState onRetry={() => void detail.refetch()} retrying={detail.isFetching} />
        )
      ) : report ? (
        <Content report={report} onResolve={onResolve} onDismiss={onDismiss} />
      ) : (
        <div aria-busy="true" aria-label={t('common.loading')} className="flex flex-col gap-3">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-48 rounded-2xl" />
        </div>
      )}
    </Drawer>
  )
}
