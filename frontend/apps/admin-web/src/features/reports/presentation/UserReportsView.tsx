import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { formatDate } from '@/core/format'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { Button } from '@/core/ui/button'
import { DataTable, type Column } from '@/core/ui/data-table/DataTable'
import { DataTableToolbar } from '@/core/ui/data-table/DataTableToolbar'
import { EmptyState } from '@/core/ui/empty-state'
import { PageHeader } from '@/core/ui/page-header'
import { canViewTargetAccount } from '../application/reportActions'
import { REPORT_REASONS, REPORT_SORT_FIELDS, type UserReport } from '../application/types'
import { ReportGroupSwitch, ReportTabs } from './ReportTabs'
import { ReportPersonCell, ReportResultBadge, ReportTargetCell } from './ReportTargetCell'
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
  const { tab, group, setTab, setGroup, openReport } = useReportsParams()
  const url = useTableUrlState(SCHEMA)
  const { result } = useUserReportsList(url.state, group)
  const rows = useMemo(() => result.data?.items ?? [], [result.data])
  const counts = result.data?.counts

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
        actions={<ReportGroupSwitch group={group} counts={counts} onChange={setGroup} />}
      />
      <ReportTabs tab={tab} onChange={setTab} />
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
    </>
  )
}
