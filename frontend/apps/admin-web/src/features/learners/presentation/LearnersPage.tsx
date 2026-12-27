import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { formatDate, formatNumber } from '@/core/format'
import { useRowSelection } from '@/core/hooks/useRowSelection'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { Avatar } from '@/core/ui/avatar'
import { Button } from '@/core/ui/button'
import { CopyButton } from '@/core/ui/copy-button'
import { DataTable, type Column } from '@/core/ui/data-table/DataTable'
import { DataTableToolbar } from '@/core/ui/data-table/DataTableToolbar'
import { DropdownMenuItem } from '@/core/ui/dropdown-menu'
import { EmptyState } from '@/core/ui/empty-state'
import { PageHeader } from '@/core/ui/page-header'
import { canDelete, canSuspend, canUnsuspend, hasActions } from '../application/learnerActions'
import { CEFR_LEVELS, LEARNER_SORT_FIELDS, LEARNER_STATUSES, type Learner } from '../application/types'
import { DeleteLearnerDialog } from './DeleteLearnerDialog'
import { LearnerStatusCell } from './LearnerStatusCell'
import { SuspendLearnersDialog } from './SuspendLearnersDialog'
import { UnsuspendLearnersDialog } from './UnsuspendLearnersDialog'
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
  const { state } = url
  const selection = useRowSelection(
    rows.map((r) => r.userId),
    JSON.stringify([state.page, state.pageSize, state.q, state.selects, state.from, state.to, state.sort]),
  )
  const [dialog, setDialog] = useState<{ kind: 'suspend' | 'unsuspend'; targets: Learner[] } | null>(null)
  const [deleting, setDeleting] = useState<Learner | null>(null)
  const picked = rows.filter((r) => selection.selected.has(r.userId))

  // Như biểu đồ cấp độ ở Dashboard: "A1 · Tập sự" (GAP-125).
  const levelLabel = (level: string | null) => (level ? t('dashboard.levels.label', { level, rank: t(`dashboard.levels.rank.${level}`) }) : t('learners.list.noLevel'))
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
    {
      id: 'email',
      header: t('learners.list.cols.email'),
      cell: (r) => (
        <span className="flex min-w-0 items-center gap-1">
          <span className="truncate">{r.email}</span>
          <CopyButton text={r.email} label={t('learners.list.copyEmail', { email: r.email })} copiedMessage={t('learners.list.emailCopied')} failedMessage={t('learners.list.copyFailed')} />
        </span>
      ),
      sortable: true,
      truncate: true,
      // 15.5rem để cả bảng vừa 1366px (UI-4) khi có nút sao chép; email dài cắt … kèm title, chép đủ bằng nút sao chép
      width: '15.5rem',
      titleText: (r) => r.email,
    },
    { id: 'createdAt', header: t('learners.list.cols.registered'), cell: (r) => <span className="whitespace-nowrap">{formatDate(r.registeredAt)}</span>, sortable: true },
    {
      id: 'cefrLevel',
      header: t('learners.list.cols.level'),
      // Chỉ hiện "A1" để bảng vừa 1366px (UI-4); tên hạng "A1 · Tập sự" ở tooltip và cho trình đọc màn hình (GAP-125)
      cell: (r) =>
        r.cefrLevel ? (
          <span className="whitespace-nowrap" title={levelLabel(r.cefrLevel)} data-testid="level-cell">
            <span aria-hidden="true">{r.cefrLevel}</span>
            <span className="sr-only">{levelLabel(r.cefrLevel)}</span>
          </span>
        ) : (
          <span className="whitespace-nowrap">{levelLabel(null)}</span>
        ),
      sortable: true,
    },
    { id: 'lessonsCompleted', header: t('learners.list.cols.lessons'), cell: (r) => formatNumber(r.lessonsCompleted), align: 'right' },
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
        selection={selection}
        emptyState={<EmptyState title={t('learners.list.empty')} description={t('learners.list.emptyBody')} />}
        // Tài khoản Chờ xóa chỉ xem: không có menu thao tác (mở chi tiết bằng bấm dòng).
        rowActions={(r) =>
          hasActions(r) ? (
            <>
              <DropdownMenuItem onSelect={() => open(r)}>{t('learners.list.viewDetail')}</DropdownMenuItem>
              {canSuspend(r) ? <DropdownMenuItem onSelect={() => setDialog({ kind: 'suspend', targets: [r] })}>{t('learners.actions.suspend')}</DropdownMenuItem> : null}
              {canUnsuspend(r) ? <DropdownMenuItem onSelect={() => setDialog({ kind: 'unsuspend', targets: [r] })}>{t('learners.actions.unsuspend')}</DropdownMenuItem> : null}
              {canDelete(r) ? <DropdownMenuItem className="text-coral-700" onSelect={() => setDeleting(r)}>{t('learners.actions.delete')}</DropdownMenuItem> : null}
            </>
          ) : null
        }
        // Xóa chỉ từng tài khoản (không xóa hàng loạt, UC-16 bước 5). Hàng loạt chỉ có Đình chỉ và Gỡ đình chỉ (UC-16 A1); mỗi nút bật khi có ít nhất một dòng hợp lệ, dòng khác bị bỏ qua và báo trong toast.
        bulkActions={
          <>
            <Button variant="destructive-soft" size="sm" disabled={!picked.some(canSuspend)} onClick={() => setDialog({ kind: 'suspend', targets: picked })}>
              {t('learners.actions.suspend')}
            </Button>
            <Button variant="secondary" size="sm" disabled={!picked.some(canUnsuspend)} onClick={() => setDialog({ kind: 'unsuspend', targets: picked })}>
              {t('learners.actions.unsuspend')}
            </Button>
          </>
        }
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
      <DeleteLearnerDialog target={deleting} graceDays={result.data?.deletionGraceDays ?? null} onClose={() => setDeleting(null)} />
      <SuspendLearnersDialog targets={dialog?.kind === 'suspend' ? dialog.targets : null} onClose={() => setDialog(null)} onDone={selection.clear} />
      <UnsuspendLearnersDialog targets={dialog?.kind === 'unsuspend' ? dialog.targets : null} onClose={() => setDialog(null)} onDone={selection.clear} />
    </>
  )
}
