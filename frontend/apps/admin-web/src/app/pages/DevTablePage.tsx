import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { i18n } from '@/core/infrastructure/i18n'
import devVi from '@/core/infrastructure/i18n/locales/dev.vi.json'
import { formatDate } from '@/core/format'
import { useRowSelection } from '@/core/hooks/useRowSelection'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { Badge } from '@/core/ui/badge'
import { Button } from '@/core/ui/button'
import { DataTable, type Column } from '@/core/ui/data-table/DataTable'
import { DataTableToolbar } from '@/core/ui/data-table/DataTableToolbar'
import { DropdownMenuItem } from '@/core/ui/dropdown-menu'
import { notify } from '@/core/ui/notify'
import { PageHeader } from '@/core/ui/page-header'
import { queryDemo, type DemoRow } from './devTableServer'

i18n.addResourceBundle('vi', 'translation', devVi, true, true)

const schema: TableUrlSchema = {
  sortable: ['name', 'createdAt'],
  defaultSort: { field: 'createdAt', dir: 'desc' },
  selects: { status: ['active', 'suspended'] },
  dateRange: true,
}

/** /dev/table: demo DataTable với kho 126 dòng, độ trễ, lọc/sắp xếp/phân trang giả lập phía server, nút giả lỗi và giả rỗng. */
export default function DevTablePage() {
  const { t } = useTranslation()
  const url = useTableUrlState(schema)
  const { state } = url
  const [mode, setMode] = useState<'ok' | 'error' | 'empty'>('ok')

  const query = useQuery({
    queryKey: ['dev-table', mode, state],
    queryFn: () => queryDemo({ q: state.q, status: state.selects.status ?? null, from: state.from, to: state.to, sort: state.sort, page: state.page, pageSize: state.pageSize, mode }),
    placeholderData: keepPreviousData,
    enabled: url.rangeError === null,
    retry: false,
  })

  const rows = query.data?.rows ?? []
  const selection = useRowSelection(
    rows.map((r) => r.id),
    JSON.stringify([state.page, state.pageSize, state.q, state.selects, state.from, state.to, state.sort, mode]),
  )

  const columns: Column<DemoRow>[] = [
    { id: 'name', header: t('dev.table.name'), cell: (r) => <span className="font-bold">{r.name}</span>, sortable: true },
    { id: 'email', header: t('dev.table.email'), cell: (r) => r.email },
    {
      id: 'status',
      header: t('dev.table.status'),
      cell: (r) => <Badge tone={r.status === 'active' ? 'success' : 'danger'}>{t(`dev.table.${r.status}`)}</Badge>,
    },
    { id: 'createdAt', header: t('dev.table.createdAt'), cell: (r) => formatDate(r.createdAt), sortable: true },
    { id: 'note', header: t('dev.table.note'), cell: (r) => r.note, truncate: true, width: '16rem', titleText: (r) => r.note },
  ]

  // Lỗi của URL hiện tại thì báo lỗi, không hiện dữ liệu trang trước. Khoảng ngày sai: không gọi API, bảng rỗng.
  const waiting = url.rangeError !== null
  const status = query.isError ? 'error' : query.data || waiting ? 'ready' : 'loading'

  return (
    <>
      <PageHeader
        title={t('dev.table.title')}
        description={t('dev.table.intro')}
        actions={
          <>
            <Button variant={mode === 'error' ? 'destructive' : 'secondary'} onClick={() => setMode(mode === 'error' ? 'ok' : 'error')}>
              {t('dev.table.fakeError')}
            </Button>
            <Button variant={mode === 'empty' ? 'primary' : 'secondary'} onClick={() => setMode(mode === 'empty' ? 'ok' : 'empty')}>
              {t('dev.table.fakeEmpty')}
            </Button>
          </>
        }
      />
      <DataTable
        caption={t('dev.table.title')}
        columns={columns}
        rows={waiting ? [] : rows}
        total={waiting ? 0 : (query.data?.total ?? 0)}
        getRowId={(r) => r.id}
        getRowLabel={(r) => r.name}
        status={status}
        isFetching={query.isFetching && query.isPlaceholderData}
        onRetry={() => void query.refetch()}
        url={url}
        selection={selection}
        onRowOpen={(r) => notify.success(t('dev.table.opened', { name: r.name }))}
        toolbar={
          <DataTableToolbar
            url={url}
            searchLabel={t('dev.table.search')}
            dateRange
            selects={[
              {
                key: 'status',
                label: t('dev.table.status'),
                allLabel: t('dev.table.allStatuses'),
                options: [
                  { value: 'active', label: t('dev.table.active') },
                  { value: 'suspended', label: t('dev.table.suspended') },
                ],
              },
            ]}
          />
        }
        bulkActions={
          <Button
            variant="destructive-soft"
            size="sm"
            onClick={() => {
              notify.success(t('dev.table.bulkDone', { n: selection.selected.size }))
              selection.clear()
            }}
          >
            {t('dev.table.bulkAction')}
          </Button>
        }
        rowActions={(r) => <DropdownMenuItem onSelect={() => notify.success(t('dev.table.edited', { name: r.name }))}>{t('dev.table.edit')}</DropdownMenuItem>}
      />
    </>
  )
}
