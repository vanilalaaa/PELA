import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { X } from '@phosphor-icons/react'
import { InlineAlert } from '@/core/ui/inline-alert'
import { HIGHLIGHT_MS, HIGHLIGHT_PARAM, highlightOutcome } from '../application/highlight'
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
  const [params, setParams] = useSearchParams()
  const highlight = params.get(HIGHLIGHT_PARAM)
  // logId không thấy trên trang (giữ sau khi bỏ tham số để còn hiện thông báo) và logId người dùng đã đóng thông báo.
  const [missingId, setMissingId] = useState<string | null>(null)
  const [dismissedId, setDismissedId] = useState<string | null>(null)
  const dropHighlight = useCallback(
    () =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.delete(HIGHLIGHT_PARAM)
          return next
        },
        { replace: true },
      ),
    [setParams],
  )
  // Mở từ Dashboard (`?highlight=<logId>`): bỏ mọi bộ lọc và về trang 1 để tìm dòng trên trang mới nhất.
  const clean = !url.hasFilters && url.state.page === 1
  useEffect(() => {
    if (highlight && !clean) setParams(new URLSearchParams({ [HIGHLIGHT_PARAM]: highlight }), { replace: true })
  }, [highlight, clean, setParams])
  const ready = clean && result.data && !result.isPlaceholderData && !result.isFetching
  const outcome = highlightOutcome(highlight, ready ? rows : null)
  // Không thấy dòng: nhớ id để hiện thông báo (cập nhật trong lúc render, không qua effect).
  if (outcome === 'missing' && highlight && missingId !== highlight) setMissingId(highlight)
  // Tô sáng rồi tự tắt sau HIGHLIGHT_MS (Figma AFTER_DELAY); không thấy dòng thì bỏ tham số ngay. Bỏ tham số luôn bằng replace.
  useEffect(() => {
    if (outcome === 'found') {
      const timer = window.setTimeout(dropHighlight, HIGHLIGHT_MS)
      return () => window.clearTimeout(timer)
    }
    if (outcome === 'missing') dropHighlight()
    return undefined
  }, [outcome, dropHighlight])
  const missing = missingId !== null && missingId !== dismissedId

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
      {missing ? (
        <div className="px-7 pt-4">
          <InlineAlert tone="info">
            <span className="flex items-start gap-3">
              {t('activity.highlight.notFound')}
              <button type="button" aria-label={t('activity.highlight.close')} onClick={() => setDismissedId(missingId)} className="-my-1 ml-auto flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-blue-100">
                <X aria-hidden="true" size={14} weight="bold" />
              </button>
            </span>
          </InlineAlert>
        </div>
      ) : null}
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
        highlightedRowId={outcome === 'found' ? highlight : null}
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
