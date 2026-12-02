import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { formatDate, formatNumber } from '@/core/format'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { Avatar } from '@/core/ui/avatar'
import { DataTable, type Column } from '@/core/ui/data-table/DataTable'
import { DataTableToolbar } from '@/core/ui/data-table/DataTableToolbar'
import { DropdownMenuItem } from '@/core/ui/dropdown-menu'
import { EmptyState } from '@/core/ui/empty-state'
import { PageHeader } from '@/core/ui/page-header'
import { hasActions } from '../application/learnerActions'
import { CEFR_LEVELS, LEARNER_SORT_FIELDS, LEARNER_STATUSES, type Learner } from '../application/types'
import { LearnerStatusCell } from './LearnerStatusCell'
import { useLearnersList } from './useLearnersData'

/** Khai báo URL của danh sách: hằng số ngoài component (trạng thái bảng nằm trên URL, kể cả kỳ Ngày/Tuần/Tháng/Năm). */
const SCHEMA: TableUrlSchema = {
  sortable: LEARNER_SORT_FIELDS,
  defaultSort: { field: 'createdAt', dir: 'desc' },
  selects: { status: LEARNER_STATUSES, cefrLevel: CEFR_LEVELS },
  dateRange: true,
  period: true,
}

/**
 * Tài khoản người học (UC-16 bước 1, Admin.Accounts.View): họ tên, email, ngày đăng ký, cấp độ, bài hoàn thành, trạng thái;
 * tìm theo tên/email không phân biệt dấu; lọc trạng thái, cấp độ, ngày đăng ký (kèm kỳ nhanh). Admin không tạo tài khoản người học.
 */
export function LearnersPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const url = useTableUrlState(SCHEMA)
  const { result } = useLearnersList(url.state)
  const rows = useMemo(() => result.data?.items ?? [], [result.data])

  const columns: Column<Learner>[] = [
    {
      id: 'fullName',
      header: t('learners.list.cols.name'),
      cell: (r) => (
        <span className="flex items-center gap-3">
          <Avatar name={r.fullName} src={r.avatarUrl} />
          <span className="truncate font-bold">{r.fullName}</span>
        </span>
      ),
      sortable: true,
      truncate: true,
      width: '17rem',
      titleText: (r) => r.fullName,
      pinned: 'left',
    },
    { id: 'email', header: t('learners.list.cols.email'), cell: (r) => r.email, sortable: true, truncate: true, width: '16rem', titleText: (r) => r.email },
    { id: 'createdAt', header: t('learners.list.cols.registered'), cell: (r) => <span className="whitespace-nowrap">{formatDate(r.registeredAt)}</span>, sortable: true },
    { id: 'cefrLevel', header: t('learners.list.cols.level'), cell: (r) => r.cefrLevel ?? t('learners.list.noLevel'), sortable: true },
    { id: 'lessonsCompleted', header: t('learners.list.cols.lessons'), cell: (r) => formatNumber(r.lessonsCompleted), sortable: true, align: 'right' },
    { id: 'status', header: t('learners.list.cols.status'), cell: (r) => <LearnerStatusCell learner={r} />, sortable: true },
  ]

  const status: 'loading' | 'error' | 'ready' = result.isError ? 'error' : result.data ? 'ready' : 'loading'
  const open = (r: Learner) => void navigate(`/learners/${r.userId}`)

  return (
    <>
      <PageHeader title={t('pages.learners')} description={t('learners.list.intro')} />
      <DataTable
        caption={t('learners.list.caption')}
        columns={columns}
        rows={rows}
        total={result.data?.total ?? 0}
        getRowId={(r) => r.userId}
        getRowLabel={(r) => r.fullName}
        status={status}
        isFetching={result.isFetching && result.isPlaceholderData}
        onRetry={() => void result.refetch()}
        url={url}
        onRowOpen={open}
        emptyState={<EmptyState title={t('learners.list.empty')} description={t('learners.list.emptyBody')} />}
        // Tài khoản Chờ xóa chỉ xem: không có menu thao tác (mở chi tiết bằng bấm dòng).
        rowActions={(r) => (hasActions(r) ? <DropdownMenuItem onSelect={() => open(r)}>{t('learners.list.viewDetail')}</DropdownMenuItem> : null)}
        toolbar={
          <DataTableToolbar
            url={url}
            searchLabel={t('learners.list.searchLabel')}
            dateRange
            periods
            dateLabels={{ from: t('learners.list.registeredFrom'), to: t('learners.list.registeredTo') }}
            selects={[
              { key: 'status', label: t('learners.list.statusLabel'), allLabel: t('learners.list.allStatuses'), options: LEARNER_STATUSES.map((v) => ({ value: v, label: t(`learners.status.${v}`) })) },
              { key: 'cefrLevel', label: t('learners.list.level'), allLabel: t('learners.list.allLevels'), options: CEFR_LEVELS.map((v) => ({ value: v, label: v })) },
            ]}
          />
        }
      />
    </>
  )
}
