import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDateTime } from '@/core/format'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { Badge } from '@/core/ui/badge'
import { Button } from '@/core/ui/button'
import { DataTable, type Column } from '@/core/ui/data-table/DataTable'
import { DataTableToolbar } from '@/core/ui/data-table/DataTableToolbar'
import { DropdownMenuItem } from '@/core/ui/dropdown-menu'
import { EmptyState } from '@/core/ui/empty-state'
import { PageHeader } from '@/core/ui/page-header'
import { isOpenAppReport, screenAndVersion } from '../application/reportActions'
import { APP_CATEGORIES, APP_SOURCES, type AppReport } from '../application/types'
import { AppReportDrawer } from './AppReportDrawer'
import { DismissAppReportDialog } from './DismissAppReportDialog'
import { ReportPersonCell } from './ReportTargetCell'
import { ReportTabs } from './ReportTabs'
import { ResolveAppReportDialog } from './ResolveAppReportDialog'
import { useAppReportsList, useReportsParams } from './useReportsData'

/**
 * Khai báo URL của bảng báo lỗi: hằng số ngoài component. Luôn mới nhất lên đầu (openapi không có tham số sắp xếp cho
 * `/admin/app-reports`); lọc theo loại, nguồn và ngày gửi.
 */
const SCHEMA: TableUrlSchema = {
  selects: { category: APP_CATEGORIES, source: APP_SOURCES },
  dateRange: true,
}

const STATUS_TONE = { open: 'warning', resolved: 'success', dismissed: 'neutral' } as const
/** Màu chữ cột Loại theo Figma 1072:85425: Lỗi đỏ, Sai nội dung vàng, Góp ý xanh. */
const CATEGORY_TONE = { bug: 'text-coral-700', wrong_content: 'text-amber-700', suggestion: 'text-blue-700', other: 'text-gray-700' } as const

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
  const counts = result.data?.counts ?? undefined

  const screenText = (r: AppReport) => {
    const v = screenAndVersion(r.context)
    if (!v) return ''
    return [v.screen, v.version ? t('reports.app.version', { version: v.version }) : null].filter(Boolean).join(' · ')
  }
  const screenCell = (r: AppReport) => screenText(r) || <span className="text-gray-500">{t('reports.app.noScreen')}</span>
  const columns: Column<AppReport>[] = [
    // Thứ tự cột theo Figma 1072:85425 (GAP-128); nội dung báo lỗi xem trong drawer.
    { id: 'reporter', header: t('reports.app.cols.reporter'), cell: (r) => (r.reporter ? <ReportPersonCell person={r.reporter} /> : <span className="font-semibold text-gray-500 italic">{t('reports.app.reporterDeleted')}</span>), truncate: true, width: '16rem', titleText: (r) => r.reporter?.fullName ?? '', pinned: 'left' },
    { id: 'category', header: t('reports.app.cols.category'), cell: (r) => <span className={`whitespace-nowrap font-bold ${CATEGORY_TONE[r.category]}`}>{t(`reports.app.categories.${r.category}`)}</span> },
    { id: 'source', header: t('reports.app.cols.source'), cell: (r) => <span className="whitespace-nowrap">{t(`reports.app.sources.${r.source}`)}</span> },
    { id: 'screen', header: t('reports.app.cols.screen'), cell: (r) => screenCell(r), truncate: true, width: '14rem', titleText: (r) => screenText(r) },
    { id: 'createdAt', header: t('reports.app.cols.sent'), cell: (r) => <span className="whitespace-nowrap">{formatDateTime(r.createdAt)}</span> },
    { id: 'status', header: t('reports.app.cols.status'), cell: (r: AppReport) => <Badge tone={STATUS_TONE[r.status]}>{t(`reports.app.status.${r.status}`)}</Badge> },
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
      />
      <ReportTabs tab={tab} onChange={setTab} group={group} counts={counts} onGroupChange={setGroup} />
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
