import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDate } from '@/core/format'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { Badge } from '@/core/ui/badge'
import { Button } from '@/core/ui/button'
import { DataTable, type Column } from '@/core/ui/data-table/DataTable'
import { DataTableToolbar } from '@/core/ui/data-table/DataTableToolbar'
import { DropdownMenuItem } from '@/core/ui/dropdown-menu'
import { EmptyState } from '@/core/ui/empty-state'
import { PageHeader } from '@/core/ui/page-header'
import { isOpenAppReport } from '../application/reportActions'
import { APP_CATEGORIES, APP_SOURCES, REPORT_SORT_FIELDS, type AppReport } from '../application/types'
import { AppReportDrawer } from './AppReportDrawer'
import { DismissAppReportDialog } from './DismissAppReportDialog'
import { ReportPersonCell } from './ReportTargetCell'
import { ReportGroupSwitch, ReportTabs } from './ReportTabs'
import { ResolveAppReportDialog } from './ResolveAppReportDialog'
import { useAppReportsList, useReportsParams } from './useReportsData'

/** Khai báo URL của bảng báo lỗi: hằng số ngoài component. Mặc định mới nhất lên đầu; lọc theo loại, nguồn và ngày gửi. */
const SCHEMA: TableUrlSchema = {
  sortable: REPORT_SORT_FIELDS,
  defaultSort: { field: 'createdAt', dir: 'desc' },
  selects: { category: APP_CATEGORIES, source: APP_SOURCES },
  dateRange: true,
}

const STATUS_TONE = { open: 'warning', resolved: 'success', dismissed: 'neutral' } as const

/**
 * Tab "Báo lỗi ứng dụng" (UC-31): hai nhóm Chưa xử lý và Đã xử lý, mới nhất lên đầu; lọc theo loại, nguồn và ngày gửi.
 * Bấm dòng mở drawer (`?report=`). Hành động: Bỏ qua và Xử lý xong (ghi chú không bắt buộc). Không có hàng loạt.
 */
export function AppReportsView() {
  const { t } = useTranslation()
  const { tab, group, reportId, setTab, setGroup, openReport, closeReport } = useReportsParams()
  const [dialog, setDialog] = useState<{ kind: 'resolve' | 'dismiss'; report: AppReport; fromDrawer: boolean } | null>(null)
  const url = useTableUrlState(SCHEMA)
  const { result } = useAppReportsList(url.state, group)
  const rows = useMemo(() => result.data?.items ?? [], [result.data])
  const counts = result.data?.counts

  const columns: Column<AppReport>[] = [
    { id: 'category', header: t('reports.app.cols.category'), cell: (r) => <span className="whitespace-nowrap font-bold">{t(`reports.app.categories.${r.category}`)}</span>, pinned: 'left' },
    { id: 'message', header: t('reports.app.cols.message'), cell: (r) => r.message, truncate: true, width: '24rem', titleText: (r) => r.message },
    { id: 'reporter', header: t('reports.app.cols.reporter'), cell: (r) => (r.reporter ? <ReportPersonCell person={r.reporter} /> : <span className="font-semibold text-gray-500 italic">{t('reports.app.reporterDeleted')}</span>), truncate: true, width: '16rem', titleText: (r) => r.reporter?.fullName ?? '' },
    { id: 'source', header: t('reports.app.cols.source'), cell: (r) => t(`reports.app.sources.${r.source}`) },
    { id: 'createdAt', header: t('reports.app.cols.sent'), cell: (r) => <span className="whitespace-nowrap">{formatDate(r.createdAt)}</span>, sortable: true },
    ...(group === 'closed' ? [{ id: 'result', header: t('reports.app.cols.result'), cell: (r: AppReport) => <Badge tone={STATUS_TONE[r.status]}>{t(`reports.app.status.${r.status}`)}</Badge> }] : []),
    {
      id: 'open',
      header: '',
      cell: (r) => (
        <Button variant="ghost" size="sm" onClick={() => openReport(r.reportId)}>
          {t('reports.user.viewDetail')}
        </Button>
      ),
      align: 'right',
    },
  ]

  const status: 'loading' | 'error' | 'ready' = result.isError ? 'error' : result.data ? 'ready' : 'loading'
  const total = group === 'open' ? counts?.open : counts?.closed

  return (
    <>
      <PageHeader
        title={t('pages.reports')}
        description={total === undefined ? undefined : t(group === 'open' ? 'reports.app.subtitleOpen' : 'reports.app.subtitleClosed', { n: total })}
        actions={<ReportGroupSwitch group={group} counts={counts} onChange={setGroup} />}
      />
      <ReportTabs tab={tab} onChange={setTab} />
      <DataTable
        caption={t('reports.app.caption')}
        columns={columns}
        rows={rows}
        total={result.data?.total ?? 0}
        getRowId={(r) => r.reportId}
        getRowLabel={(r) => t(`reports.app.categories.${r.category}`)}
        status={status}
        isFetching={result.isFetching && result.isPlaceholderData}
        onRetry={() => void result.refetch()}
        url={url}
        onRowOpen={(r) => openReport(r.reportId)}
        rowActions={(r) => (
          <>
            <DropdownMenuItem onSelect={() => openReport(r.reportId)}>{t('reports.user.viewDetail')}</DropdownMenuItem>
            {isOpenAppReport(r) ? <DropdownMenuItem onSelect={() => setDialog({ kind: 'resolve', report: r, fromDrawer: false })}>{t('reports.app.drawer.resolve')}</DropdownMenuItem> : null}
            {isOpenAppReport(r) ? <DropdownMenuItem onSelect={() => setDialog({ kind: 'dismiss', report: r, fromDrawer: false })}>{t('reports.app.drawer.dismiss')}</DropdownMenuItem> : null}
          </>
        )}
        emptyState={
          group === 'open' ? (
            <EmptyState title={t('reports.app.emptyOpen')} description={t('reports.app.emptyOpenBody')} />
          ) : (
            <EmptyState title={t('reports.app.emptyClosed')} description={t('reports.app.emptyClosedBody')} />
          )
        }
        toolbar={
          <DataTableToolbar
            url={url}
            dateRange
            dateLabels={{ from: t('reports.user.sentFrom'), to: t('reports.user.sentTo') }}
            selects={[
              { key: 'category', label: t('reports.app.cols.category'), allLabel: t('reports.app.allCategories'), options: APP_CATEGORIES.map((v) => ({ value: v, label: t(`reports.app.categories.${v}`) })) },
              { key: 'source', label: t('reports.app.cols.source'), allLabel: t('reports.app.allSources'), options: APP_SOURCES.map((v) => ({ value: v, label: t(`reports.app.sources.${v}`) })) },
            ]}
          />
        }
      />
      <AppReportDrawer reportId={reportId} onClose={closeReport} onResolve={(r) => setDialog({ kind: 'resolve', report: r, fromDrawer: true })} onDismiss={(r) => setDialog({ kind: 'dismiss', report: r, fromDrawer: true })} />
      <ResolveAppReportDialog report={dialog?.kind === 'resolve' ? dialog.report : null} onClose={() => setDialog(null)} onDone={dialog?.fromDrawer ? closeReport : undefined} />
      <DismissAppReportDialog report={dialog?.kind === 'dismiss' ? dialog.report : null} onClose={() => setDialog(null)} onDone={dialog?.fromDrawer ? closeReport : undefined} />
    </>
  )
}
