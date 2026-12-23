import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { WRITING_CEFR_LEVELS, WRITING_QUESTION_TYPES } from '@pela/domain'
import { useUseCases } from '@/app/useCases'
import { formatDate } from '@/core/format'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { DataTable, type Column } from '@/core/ui/data-table/DataTable'
import { DataTableToolbar } from '@/core/ui/data-table/DataTableToolbar'
import { DropdownMenuItem } from '@/core/ui/dropdown-menu'
import { EmptyState } from '@/core/ui/empty-state'
import { writingSortFields } from '../application/listSort'
import type { WritingListItem } from '../application/writingTypes'
import { useWritingOptions } from './useWritingData'
import { useWritingList } from './useWritingList'
import { WritingActiveJobs } from './WritingActiveJobs'
import { WritingRetireDialog } from './WritingRetireDialog'
import { WritingStatusBadge } from './WritingStatusBadge'

const STATUSES = ['active', 'retired'] as const

/**
 * Danh sách đề Writing (Question Bank, skill=writing): nội dung đề, loại bài, topic, level, khoảng số từ, trạng thái, ngày tạo;
 * lọc topic, level, trạng thái, tìm theo nội dung đề; lọc và phân trang ở server. Lọc loại bài và sắp xếp chỉ có khi server nhận
 * (`capabilities.listFilters`, API-77): chế độ API hiện luôn mới nhất trước. Không có Độ khó (ADMIN-FLOW-2).
 */
export function WritingListView() {
  const { t } = useTranslation()
  const { writing } = useUseCases()
  const navigate = useNavigate()
  const options = useWritingOptions()
  const listFilters = writing.catalog.capabilities.listFilters
  const sortFields = writingSortFields(writing.catalog.capabilities)

  const schema = useMemo<TableUrlSchema>(
    () => ({
      ...(sortFields.length > 0 ? { sortable: sortFields, defaultSort: { field: 'createdAt', dir: 'desc' } as const } : {}),
      selects: { topic: options.topics, cefrLevel: WRITING_CEFR_LEVELS, ...(listFilters ? { questionType: WRITING_QUESTION_TYPES } : {}), status: STATUSES },
    }),
    [options.topics, listFilters, sortFields],
  )
  const url = useTableUrlState(schema)
  const { result } = useWritingList(url.state)

  const [retiring, setRetiring] = useState<string | null>(null)
  const data = result.data
  const open = (r: WritingListItem) => void navigate(`/question-bank/writing/${r.itemId}`)

  const columns: Column<WritingListItem>[] = ([
    { id: 'title', header: t('writing.list.cols.text'), cell: (r) => <span className="font-bold">{r.text}</span>, sortable: true, truncate: true, width: '17rem', titleText: (r) => r.text, pinned: 'left' },
    { id: 'taskType', header: t('writing.list.cols.type'), cell: (r) => <span className="whitespace-nowrap">{t(`writing.types.${r.questionType}`, { defaultValue: r.questionType })}</span>, sortable: true, width: '7rem' },
    { id: 'topic', header: t('writing.list.cols.topic'), cell: (r) => r.topic, sortable: true, truncate: true, width: '8rem', titleText: (r) => r.topic },
    { id: 'cefrLevel', header: t('writing.list.cols.level'), cell: (r) => r.cefrLevel, sortable: true },
    { id: 'minWords', header: t('writing.list.cols.words'), cell: (r) => <span className="whitespace-nowrap">{r.minWords === null || r.maxWords === null ? t('common.dash') : t('writing.list.wordRange', { min: r.minWords, max: r.maxWords })}</span>, sortable: true, width: '7rem' },
    { id: 'status', header: t('writing.list.cols.status'), cell: (r) => <WritingStatusBadge status={r.status} />, width: '7.5rem' },
    { id: 'createdAt', header: t('writing.list.cols.created'), cell: (r) => <span className="whitespace-nowrap">{formatDate(r.createdAt)}</span>, sortable: true, width: '8rem' },
  ] satisfies Column<WritingListItem>[]).map((c) => ({ ...c, sortable: Boolean(c.sortable) && sortFields.includes(c.id) }))

  const status: 'loading' | 'error' | 'ready' = result.isError ? 'error' : result.data ? 'ready' : 'loading'
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {writing.catalog.capabilities.jobs ? (
        <div className="px-7 pt-5">
          <WritingActiveJobs />
        </div>
      ) : null}
      <DataTable
        caption={t('writing.list.caption')}
        columns={columns}
        rows={data?.items ?? []}
        total={data?.total ?? 0}
        getRowId={(r) => r.itemId}
        getRowLabel={(r) => r.text}
        status={status}
        isFetching={result.isFetching && result.isPlaceholderData}
        onRetry={() => void result.refetch()}
        url={url}
        onRowOpen={open}
        emptyState={<EmptyState title={t('writing.list.empty')} description={t('writing.list.emptyBody')} />}
        rowActions={(r) => (
          <>
            <DropdownMenuItem onSelect={() => open(r)}>{t('writing.list.viewEdit')}</DropdownMenuItem>
            {r.status === 'active' ? <DropdownMenuItem onSelect={() => setRetiring(r.itemId)}>{t('writing.retire.action')}</DropdownMenuItem> : null}
          </>
        )}
        toolbar={
          <DataTableToolbar
            url={url}
            searchLabel={t('writing.list.searchLabel')}
            selects={[
              ...(options.topics.length > 0 ? [{ key: 'topic', label: t('writing.list.topic'), allLabel: t('writing.list.allTopics'), options: options.topics.map((v) => ({ value: v, label: v })) }] : []),
              { key: 'cefrLevel', label: t('writing.list.level'), allLabel: t('writing.list.allLevels'), options: WRITING_CEFR_LEVELS.map((v) => ({ value: v, label: v })) },
              ...(listFilters ? [{ key: 'questionType', label: t('writing.list.typeLabel'), allLabel: t('writing.list.allTypes'), options: WRITING_QUESTION_TYPES.map((v) => ({ value: v, label: t(`writing.types.${v}`) })) }] : []),
              { key: 'status', label: t('writing.list.statusLabel'), allLabel: t('writing.list.allStatuses'), options: STATUSES.map((v) => ({ value: v, label: t(`writing.list.status.${v}`) })) },
            ]}
          />
        }
      />
      <WritingRetireDialog itemId={retiring} onClose={() => setRetiring(null)} />
    </div>
  )
}
