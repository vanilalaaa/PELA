import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { formatDate } from '@/core/format'
import { useUseCases } from '@/app/useCases'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { Button } from '@/core/ui/button'
import { DataTable, type Column } from '@/core/ui/data-table/DataTable'
import { useRowSelection } from '@/core/hooks/useRowSelection'
import { DataTableToolbar } from '@/core/ui/data-table/DataTableToolbar'
import { DropdownMenuItem } from '@/core/ui/dropdown-menu'
import { EmptyState } from '@/core/ui/empty-state'
import { PageHeader } from '@/core/ui/page-header'
import { canBanReport, canIgnoreReport, canViewTargetAccount } from '../application/reportActions'
import { REPORT_REASONS, REPORT_SORT_FIELDS, type UserReport } from '../application/types'
import { BanReportDialog } from './BanReportDialog'
import { IgnoreReportDialog } from './IgnoreReportDialog'
import { IgnoreReportsDialog } from './IgnoreReportsDialog'
import { ReportTabs } from './ReportTabs'
import { ReportPersonCell, ReportResultBadge, ReportTargetCell } from './ReportTargetCell'
import { UserReportDrawer } from './UserReportDrawer'
import { useReportsParams, useUserReportsList } from './useReportsData'

/** Khai báo URL của bảng: hằng số ngoài component. Mặc định mới nhất lên đầu; lọc theo lý do và ngày gửi (UC-29, Admin.Moderation). */
const SCHEMA: TableUrlSchema = {
  sortable: REPORT_SORT_FIELDS,
  defaultSort: { field: 'createdAt', dir: 'desc' },
  selects: { reason: REPORT_REASONS },
  dateRange: true,
}

/**
 * Tab "Report người dùng" (UC-29 bước 1): hai nhóm Chưa xử lý và Đã xử lý, mới nhất lên đầu; lọc theo lý do và ngày gửi.
 * Bấm dòng hoặc "Xem chi tiết" mở drawer (`?report=`). Dòng đã xử lý có "Xem tài khoản" thay cho "Gỡ đình chỉ" (ADMIN-FLOW-6).
 */
export function UserReportsView() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { tab, group, reportId, setTab, setGroup, openReport, closeReport } = useReportsParams()
  // `fromDrawer`: xử lý xong từ drawer thì đóng drawer; từ menu dòng thì chỉ tải lại bảng.
  const [dialog, setDialog] = useState<{ kind: 'ban' | 'ignore'; report: UserReport; fromDrawer: boolean } | null>(null)
  const url = useTableUrlState(SCHEMA)
  const { result } = useUserReportsList(url.state, group)
  const rows = useMemo(() => result.data?.items ?? [], [result.data])
  const counts = result.data?.counts ?? undefined
  // Bỏ qua hàng loạt (API-33, `POST /admin/reports/ignore-batch`) có ở cả chế độ API và mock; cột chọn và thanh hành động chỉ hiện ở nhóm Chưa xử lý.
  const { reports } = useUseCases()
  const bulk = reports.bulkIgnoreEnabled && group === 'open'
  const { state } = url
  const selection = useRowSelection(
    rows.map((r) => r.reportId),
    JSON.stringify([group, state.page, state.pageSize, state.selects, state.from, state.to, state.sort]),
  )
  const picked = rows.filter((r) => selection.selected.has(r.reportId))
  const [bulkOpen, setBulkOpen] = useState(false)

  const columns: Column<UserReport>[] = [
    { id: 'reporter', header: t('reports.user.cols.reporter'), cell: (r) => <ReportPersonCell person={r.reporter} />, truncate: true, width: '16rem', titleText: (r) => r.reporter.fullName ?? '', pinned: 'left' },
    { id: 'target', header: t('reports.user.cols.target'), cell: (r) => <ReportTargetCell target={r.target} />, truncate: true, width: '18rem', titleText: (r) => r.target.fullName ?? '' },
    { id: 'createdAt', header: t('reports.user.cols.sent'), cell: (r) => <span className="whitespace-nowrap">{formatDate(r.createdAt)}</span>, sortable: true },
    { id: 'reason', header: t('reports.user.cols.reason'), cell: (r) => t(`reports.reasons.${r.reason}`), truncate: true, width: '14rem', titleText: (r) => t(`reports.reasons.${r.reason}`) },
    ...(group === 'closed' ? [{ id: 'result', header: t('reports.user.cols.result'), cell: (r: UserReport) => <ReportResultBadge report={r} /> }] : []),
    {
      id: 'open',
      header: '',
      cell: (r) =>
        group === 'closed' && canViewTargetAccount(r) ? (
          <Button asChild variant="ghost" size="sm">
            <Link to={`/learners/${r.target.userId}`}>{t('reports.user.viewAccount')}</Link>
          </Button>
        ) : (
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
        description={total === undefined ? undefined : t(group === 'open' ? 'reports.user.subtitleOpen' : 'reports.user.subtitleClosed', { n: total })}
      />
      <ReportTabs tab={tab} onChange={setTab} group={group} counts={counts} onGroupChange={setGroup} />
      <DataTable
        caption={t('reports.user.caption')}
        columns={columns}
        rows={rows}
        total={result.data?.total ?? 0}
        getRowId={(r) => r.reportId}
        getRowLabel={(r) => r.reporter.fullName ?? t('reports.user.targetDeleted')}
        status={status}
        isFetching={result.isFetching && result.isPlaceholderData}
        onRetry={() => void result.refetch()}
        url={url}
        onRowOpen={(r) => openReport(r.reportId)}
        selection={bulk ? selection : undefined}
        bulkActions={
          <Button variant="secondary" size="sm" disabled={!picked.some(canIgnoreReport)} onClick={() => setBulkOpen(true)}>
            {t('reports.drawer.ignore')}
          </Button>
        }
        // Luật ở reportActions: Đình chỉ chỉ khi người bị report đang hoạt động, Bỏ qua khi report còn mở, Xem tài khoản khi tài khoản còn tồn tại.
        rowActions={(r) => (
          <>
            <DropdownMenuItem onSelect={() => openReport(r.reportId)}>{t('reports.user.viewDetail')}</DropdownMenuItem>
            {canViewTargetAccount(r) ? <DropdownMenuItem onSelect={() => void navigate(`/learners/${r.target.userId}`)}>{t('reports.user.viewAccount')}</DropdownMenuItem> : null}
            {canIgnoreReport(r) ? <DropdownMenuItem onSelect={() => setDialog({ kind: 'ignore', report: r, fromDrawer: false })}>{t('reports.drawer.ignore')}</DropdownMenuItem> : null}
            {canBanReport(r) ? <DropdownMenuItem className="text-coral-700" onSelect={() => setDialog({ kind: 'ban', report: r, fromDrawer: false })}>{t('reports.drawer.suspend')}</DropdownMenuItem> : null}
          </>
        )}
        emptyState={
          group === 'open' ? (
            <EmptyState title={t('reports.user.emptyOpen')} description={t('reports.user.emptyOpenBody')} />
          ) : (
            <EmptyState title={t('reports.user.emptyClosed')} description={t('reports.user.emptyClosedBody')} />
          )
        }
        toolbar={
          <DataTableToolbar
            url={url}
            dateRange
            dateLabels={{ from: t('reports.user.sentFrom'), to: t('reports.user.sentTo') }}
            selects={[{ key: 'reason', label: t('reports.user.reasonFilter'), allLabel: t('reports.user.allReasons'), options: REPORT_REASONS.map((v) => ({ value: v, label: t(`reports.reasons.${v}`) })) }]}
          />
        }
      />
      <UserReportDrawer reportId={reportId} onClose={closeReport} onOpenReport={openReport} onBan={(r) => setDialog({ kind: 'ban', report: r, fromDrawer: true })} onIgnore={(r) => setDialog({ kind: 'ignore', report: r, fromDrawer: true })} />
      <BanReportDialog report={dialog?.kind === 'ban' ? dialog.report : null} onClose={() => setDialog(null)} onDone={dialog?.fromDrawer ? closeReport : undefined} />
      <IgnoreReportsDialog targets={bulkOpen ? picked : null} onClose={() => setBulkOpen(false)} onDone={selection.clear} />
      <IgnoreReportDialog report={dialog?.kind === 'ignore' ? dialog.report : null} onClose={() => setDialog(null)} onDone={dialog?.fromDrawer ? closeReport : undefined} />
    </>
  )
}
