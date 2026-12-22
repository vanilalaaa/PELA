import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Lock } from '@phosphor-icons/react'
import { ACTION_GROUPS, ACTION_TYPES, actionTypeKey, actionTypesOf, groupFilterValue, type ActivityEntry } from '@/core/application/adminActivity'
import { formatDate, formatTime, type Period } from '@/core/format'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { useUseCases } from '@/app/useCases'
import { ActionTag } from '@/core/ui/action-tag'
import { Avatar } from '@/core/ui/avatar'
import { DataTable, type Column } from '@/core/ui/data-table/DataTable'
import { DataTableToolbar, type SelectFilter } from '@/core/ui/data-table/DataTableToolbar'
import { EmptyState } from '@/core/ui/empty-state'
import { PageHeader } from '@/core/ui/page-header'
import { ActivityDetailDialog } from './ActivityDetailDialog'
import { AdminCombobox } from './AdminCombobox'
import { useActivityList, useAdminOptions } from './useActivityLogData'
import { useTargetText } from '@/core/ui/use-target-text'

const UUID = /^[0-9a-fA-F-]{32,40}$/
const PERIOD_OPTIONS: readonly Period[] = ['week', 'month', 'year']

/** Khai báo URL: hằng số ngoài component. `adminId` là id động (kiểm bằng RegExp); `actionType` là `actionType` cụ thể hoặc `group:<nhóm>` (chỉ mock). */
const SCHEMA: TableUrlSchema = {
  selects: { adminId: UUID, actionType: [...ACTION_TYPES.map((a) => a.type), ...ACTION_GROUPS.map(groupFilterValue)] },
  dateRange: true,
  period: true,
}

/**
 * Nhật ký hoạt động (UC-30, BR-35): thời gian, Admin, hành động (màu theo nhóm), đối tượng, chi tiết; lọc theo Admin (gõ tìm
 * không phân biệt dấu), hành động (từng loại, gom dưới 9 nhóm) và khoảng ngày (kèm kỳ Tuần / Tháng / Năm). Chỉ đọc.
 */
export function ActivityLogPage() {
  const { t } = useTranslation()
  const { activityLog } = useUseCases()
  useDocumentTitle(t('pages.activityLog'))
  const url = useTableUrlState(SCHEMA)
  const { result } = useActivityList(url.state)
  const admins = useAdminOptions()
  const targetText = useTargetText()
  const [open, setOpen] = useState<ActivityEntry | null>(null)
  const rows = useMemo(() => result.data?.items ?? [], [result.data])

  const groupSupported = activityLog.capabilities.actionGroupFilter
  const actionFilter = useMemo<SelectFilter>(
    () => ({
      key: 'actionType',
      label: t('activity.filters.action'),
      allLabel: t('activity.filters.allActions'),
      options: [],
      groups: ACTION_GROUPS.map((g) => ({
        label: t(`activity.group.${g}`),
        options: [
          ...(groupSupported ? [{ value: groupFilterValue(g), label: t('activity.filters.wholeGroup', { group: t(`activity.group.${g}`) }) }] : []),
          ...actionTypesOf(g).map((type) => ({ value: type, label: t(`activity.type.${actionTypeKey(type)}`) })),
        ],
      })),
    }),
    [t, groupSupported],
  )

  const columns: Column<ActivityEntry>[] = [
    {
      id: 'actedAt',
      header: t('activity.cols.time'),
      cell: (r) => <span className="whitespace-nowrap text-gray-500">{`${formatDate(r.actedAt)} ${formatTime(r.actedAt)}`}</span>,
      width: '11rem',
      pinned: 'left',
    },
    {
      id: 'admin',
      header: t('activity.cols.admin'),
      cell: (r) => (
        <span className="flex items-center gap-2.5">
          <Avatar name={r.adminName} className="size-8" />
          <span className="truncate font-bold text-gray-900">{r.adminName ?? t('activity.unknownAdmin')}</span>
        </span>
      ),
      truncate: true,
      width: '15rem',
      titleText: (r) => r.adminName ?? '',
    },
    { id: 'action', header: t('activity.cols.action'), cell: (r) => <ActionTag actionType={r.actionType} />, width: '11rem' },
    { id: 'target', header: t('activity.cols.target'), cell: (r) => targetText(r), truncate: true, width: '18rem', titleText: (r) => targetText(r) },
    {
      id: 'detail',
      header: t('activity.cols.detail'),
      cell: (r) => (
        <button
          type="button"
          aria-label={t('activity.viewFor', { time: `${formatDate(r.actedAt)} ${formatTime(r.actedAt)}`, admin: r.adminName ?? t('activity.unknownAdmin') })}
          onClick={() => setOpen(r)}
          className="cursor-pointer rounded-md px-2 py-1 font-extrabold text-blue-700 hover:bg-blue-50"
        >
          {t('activity.view')}
        </button>
      ),
      width: '7rem',
    },
  ]

  const status: 'loading' | 'error' | 'ready' = result.isError ? 'error' : result.data ? 'ready' : 'loading'

  return (
    <>
      <PageHeader
        title={t('pages.activityLog')}
        description={
          <span className="flex items-center gap-1.5 text-gray-500">
            <Lock aria-hidden="true" size={16} weight="bold" />
            {t('activity.intro')}
          </span>
        }
      />
      <DataTable
        caption={t('activity.caption')}
        columns={columns}
        rows={rows}
        total={result.data?.total ?? 0}
        getRowId={(r) => r.logId}
        getRowLabel={(r) => `${formatDate(r.actedAt)} ${formatTime(r.actedAt)}`}
        status={status}
        isFetching={result.isFetching && result.isPlaceholderData}
        onRetry={() => void result.refetch()}
        url={url}
        onRowOpen={setOpen}
        emptyState={<EmptyState title={t('activity.empty.title')} description={t('activity.empty.body')} />}
        toolbar={
          <DataTableToolbar
            url={url}
            selects={[actionFilter]}
            dateRange
            periods
            periodOptions={PERIOD_OPTIONS}
            leading={
              <AdminCombobox
                options={admins.data ?? []}
                loading={admins.isLoading || (admins.isError && admins.isFetching)}
                error={admins.isError && !admins.isFetching}
                onRetry={() => void admins.refetch()}
                value={url.state.selects.adminId ?? null}
                onChange={(id) => url.setSelect('adminId', id)}
              />
            }
          />
        }
      />
      <ActivityDetailDialog entry={open} onClose={() => setOpen(null)} />
    </>
  )
}
