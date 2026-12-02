import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { LISTENING_CEFR_LEVELS } from '@pela/domain'
import { useUseCases } from '@/app/useCases'
import { formatDate, formatDuration, formatNumber } from '@/core/format'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { Badge } from '@/core/ui/badge'
import { ConfirmDialog } from '@/core/ui/confirm-dialog'
import { DataTable, type Column } from '@/core/ui/data-table/DataTable'
import { DataTableToolbar } from '@/core/ui/data-table/DataTableToolbar'
import { DropdownMenuItem } from '@/core/ui/dropdown-menu'
import { EmptyState } from '@/core/ui/empty-state'
import { InlineAlert } from '@/core/ui/inline-alert'
import { notify } from '@/core/ui/notify'
import { mapImportError } from '../application/importErrors'
import { reorderMode } from '../application/reorderMode'
import type { ListeningListItem, Page } from '../application/types'
import { ActiveJobs } from './ActiveJobs'
import { failureText } from './listeningErrorText'
import { LIST_SCHEMA_SORTABLE, useListeningList } from './useListeningList'
import { listeningKeys, useInvalidateListening, useListeningOptions } from './useListeningData'

/**
 * Danh sách bài nghe (Question Bank, skill=listening): tiêu đề, topic, level, số câu hỏi, thời lượng, trạng thái, ngày tạo;
 * lọc topic, level, trạng thái, tìm theo tiêu đề; không có Độ khó (DE-5). Chưa nối API thì hiện banner dev, không hiện dữ liệu mock.
 */
export function ListeningListView() {
  const { t } = useTranslation()
  const { listening } = useUseCases()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const invalidate = useInvalidateListening()
  const options = useListeningOptions()
  const connected = listening.catalogConnected

  const schema = useMemo<TableUrlSchema>(
    () => ({
      sortable: LIST_SCHEMA_SORTABLE,
      defaultSort: { field: 'createdAt', dir: 'desc' },
      selects: { topic: options.topics, cefrLevel: LISTENING_CEFR_LEVELS, status: ['published', 'retired'] },
    }),
    [options.topics],
  )
  const url = useTableUrlState(schema)
  const { query, result } = useListeningList(url.state, connected)
  const [retiring, setRetiring] = useState<ListeningListItem | null>(null)

  const data = result.data
  const items = data?.items ?? []
  const mode = reorderMode({ topic: query.topic, cefrLevel: query.cefrLevel, status: query.status, q: query.q }, data?.total ?? 0)
  const orderable = connected && listening.catalog.capabilities.reorder && mode.enabled

  const retire = useMutation({
    mutationFn: (item: ListeningListItem) => listening.import.retireClip(item.clipId),
    onSuccess: () => {
      setRetiring(null)
      notify.success(t('listening.list.retired'))
      void invalidate()
    },
    onError: (error) => {
      setRetiring(null)
      notify.error(failureText(mapImportError(error), t))
      void invalidate()
    },
  })

  const reorder = useMutation({
    mutationFn: ({ ids }: { ids: string[] }) => listening.catalog.reorder(query.topic!, query.cefrLevel!, ids),
    onMutate: async ({ ids }) => {
      await qc.cancelQueries({ queryKey: listeningKeys.all })
      const previous = qc.getQueryData<Page<ListeningListItem>>(listeningKeys.list(query))
      if (previous) {
        const byId = new Map(previous.items.map((i) => [i.clipId, i]))
        qc.setQueryData<Page<ListeningListItem>>(listeningKeys.list(query), { ...previous, items: ids.flatMap((id) => byId.get(id) ?? []) })
      }
      return { previous }
    },
    onError: (_e, _v, ctx) => {
      // Lỗi: trả về thứ tự cũ.
      if (ctx?.previous) qc.setQueryData(listeningKeys.list(query), ctx.previous)
      notify.error(t('listening.list.order.saveFailed'))
    },
    onSettled: () => void invalidate(),
  })

  const columns: Column<ListeningListItem>[] = [
    { id: 'title', header: t('listening.list.cols.title'), cell: (r) => <span className="font-bold">{r.title}</span>, sortable: !orderable, truncate: true, width: '22rem', titleText: (r) => r.title, pinned: 'left' },
    { id: 'topic', header: t('listening.list.cols.topic'), cell: (r) => r.topic, sortable: !orderable, truncate: true, width: '9rem', titleText: (r) => r.topic },
    { id: 'cefrLevel', header: t('listening.list.cols.level'), cell: (r) => r.cefrLevel, sortable: !orderable },
    { id: 'questionCount', header: t('listening.list.cols.questions'), cell: (r) => formatNumber(r.questionCount), sortable: !orderable, align: 'right' },
    { id: 'durationSec', header: t('listening.list.cols.duration'), cell: (r) => formatDuration(r.durationSec), sortable: !orderable },
    {
      id: 'status',
      header: t('listening.list.cols.status'),
      cell: (r) => (
        <span className="flex flex-wrap gap-1.5">
          <Badge tone={r.status === 'published' ? 'success' : 'neutral'}>{t(`listening.list.status.${r.status}`)}</Badge>
          {!r.hasAudio ? <Badge tone="warning">{t('listening.list.noAudio')}</Badge> : null}
        </span>
      ),
    },
    { id: 'createdAt', header: t('listening.list.cols.created'), cell: (r) => formatDate(r.createdAt), sortable: !orderable },
  ]

  if (!connected) {
    return (
      <div className="px-7 py-5">
        <InlineAlert tone="info">
          <p className="font-extrabold">{t('listening.list.notConnected')}</p>
          <p>{t('listening.list.notConnectedBody')}</p>
        </InlineAlert>
      </div>
    )
  }

  const status: 'loading' | 'error' | 'ready' = result.isError ? 'error' : result.data ? 'ready' : 'loading'
  const hint = !mode.enabled && listening.catalog.capabilities.reorder ? t(`listening.list.order.${mode.hint}`, { count: data?.total ?? 0, max: 50 }) : null

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="px-7 pt-5">{listening.catalog.capabilities.jobs ? <ActiveJobs /> : null}</div>
        <DataTable
          caption={t('listening.list.caption')}
          columns={columns}
          rows={items}
          total={orderable ? items.length : (data?.total ?? 0)}
          getRowId={(r) => r.clipId}
          getRowLabel={(r) => r.title}
          status={status}
          isFetching={result.isFetching && result.isPlaceholderData}
          onRetry={() => void result.refetch()}
          url={url}
          hidePagination={orderable}
          onRowOpen={(r) => void navigate(`/question-bank/listening/${r.clipId}`)}
          emptyState={<EmptyState title={t('listening.list.empty')} description={t('listening.list.emptyBody')} />}
          reorder={orderable ? { onReorder: (ids) => reorder.mutate({ ids }), disabled: reorder.isPending } : undefined}
          rowActions={(r) => (
            <>
              <DropdownMenuItem onSelect={() => void navigate(`/question-bank/listening/${r.clipId}`)}>{t('listening.list.viewEdit')}</DropdownMenuItem>
              {r.status === 'published' ? <DropdownMenuItem onSelect={() => setRetiring(r)}>{t('listening.list.retire')}</DropdownMenuItem> : null}
            </>
          )}
          toolbar={
            <>
              <DataTableToolbar
                url={url}
                searchLabel={t('listening.list.searchLabel')}
                selects={[
                  ...(options.topics.length > 0 ? [{ key: 'topic', label: t('listening.list.topic'), allLabel: t('listening.list.allTopics'), options: options.topics.map((v) => ({ value: v, label: v })) }] : []),
                  { key: 'cefrLevel', label: t('listening.list.level'), allLabel: t('listening.list.allLevels'), options: LISTENING_CEFR_LEVELS.map((v) => ({ value: v, label: v })) },
                  { key: 'status', label: t('listening.list.statusLabel'), allLabel: t('listening.list.allStatuses'), options: [{ value: 'published', label: t('listening.list.status.published') }, { value: 'retired', label: t('listening.list.status.retired') }] },
                ]}
              />
              {hint ? <p className="-mt-2 mb-3 text-caption font-bold text-gray-500">{hint}</p> : null}
              {orderable ? <p className="-mt-2 mb-3 text-caption font-bold text-blue-700">{t('listening.list.order.active')}</p> : null}
            </>
          }
        />
      </div>
      <ConfirmDialog
        open={retiring !== null}
        onOpenChange={(open) => !open && setRetiring(null)}
        title={t('listening.list.retireTitle')}
        description={t('listening.list.retireBody')}
        confirmLabel={t('listening.list.retire')}
        pendingLabel={t('listening.list.retirePending')}
        destructive
        pending={retire.isPending}
        onConfirm={() => retiring && retire.mutate(retiring)}
      />
    </>
  )
}
