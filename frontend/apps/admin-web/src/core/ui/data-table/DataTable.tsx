import { CaretDown, CaretUp, CaretUpDown } from '@phosphor-icons/react'
import { flexRender, tableFeatures, useTable, type ColumnDef, type RowData } from '@tanstack/react-table'
import { useEffect, useMemo, type ComponentProps, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useHorizontalScroll } from '@/core/hooks/useHorizontalScroll'
import type { RowSelection } from '@/core/hooks/useRowSelection'
import type { TableUrl } from '@/core/hooks/useTableUrlState'
import { Checkbox } from '../checkbox'
import { EmptyState } from '../empty-state'
import { ErrorState } from '../error-state'
import { cn } from '../lib/cn'
import { TableSkeleton } from '../table-skeleton'
import { BulkActionBar } from './BulkActionBar'
import { Pagination } from './Pagination'
import { RowActions } from './RowActions'
import { ReorderCell, ReorderProvider, SortableTr, type ReorderConfig } from './SortableRows'
import { lastPageOf } from './pageMath'

export interface Column<T extends RowData> {
  id: string
  header: string
  cell: (row: T) => ReactNode
  /** Chỉ cột khai báo mới sắp xếp được; `id` là tên trường gửi lên server (`sort=id:asc`). */
  sortable?: boolean
  /** Cắt chữ dài bằng "…" kèm `title` đầy đủ (từ `titleText`). */
  truncate?: boolean
  titleText?: (row: T) => string
  /** Độ rộng (CSS). Cột `truncate` nên có `width` để biết cắt ở đâu. */
  width?: string
  align?: 'left' | 'right'
  /** Cột nhận diện (vd. họ tên): cố định bên trái, cùng cột checkbox, khi cuộn ngang. Chỉ cột đầu tiên được ghim. */
  pinned?: 'left'
}

export interface DataTableProps<T extends RowData> {
  /** Tên bảng cho trình đọc màn hình. */
  caption: string
  columns: Column<T>[]
  rows: readonly T[]
  /** Tổng số bản ghi khớp bộ lọc (từ server). */
  total: number
  getRowId: (row: T) => string
  /**
   * `loading`: chưa có dữ liệu cho URL hiện tại. `error`: truy vấn của URL hiện tại lỗi → ErrorState, không hiện dữ liệu
   * trang trước. `ready`: có `rows`.
   */
  status: 'loading' | 'error' | 'ready'
  /** Đang tải lại trong khi vẫn có dữ liệu cũ (chỉ lúc đang tải, `keepPreviousData`): làm mờ nhẹ, không nháy skeleton. */
  isFetching?: boolean
  onRetry?: () => void
  /** Trạng thái URL (`useTableUrlState`). */
  url: TableUrl
  /** Thanh lọc phía trên (DataTableToolbar). */
  toolbar?: ReactNode
  /** Nội dung "chưa có dữ liệu" của trang (mặc định EmptyState chung). */
  emptyState?: ReactNode
  /** Bấm hoặc Enter ở dòng mở chi tiết. */
  onRowOpen?: (row: T) => void
  /** Chọn nhiều (`useRowSelection`): thêm cột checkbox; thanh hành động hiện khi có dòng được chọn. */
  selection?: RowSelection
  /** Nút của trang trong thanh hành động hàng loạt. */
  bulkActions?: ReactNode
  /** Tên dòng cho aria-label ("Chọn {tên}", "Thao tác cho {tên}"); mặc định là id. */
  getRowLabel?: (row: T) => string
  /** Menu thao tác cuối dòng: các `DropdownMenuItem`. Trả `null`/`false` thì dòng đó không có menu (vd. tài khoản Chờ xóa). */
  rowActions?: (row: T) => ReactNode
  /** Đổi thứ tự dòng (kéo thả + nút Lên/Xuống). Chỉ bật khi trang cho phép (xem điều kiện ở trang). */
  reorder?: ReorderConfig
  /** Ẩn chân trang phân trang (chế độ đổi thứ tự: cả nhóm hiện cùng lúc). */
  hidePagination?: boolean
  /** Dòng chữ ở chân bảng thay cho phân trang khi `hidePagination` (vd. "5 Admin · bấm một dòng để xem hồ sơ"). */
  footer?: ReactNode
  /** Dòng được tô sáng (vd. mở Nhật ký từ Dashboard): nền blue-50, `aria-current`, cuộn tới dòng; bỏ id thì nhạt dần 300 ms. */
  highlightedRowId?: string | null
}

const features = tableFeatures({})
const SELECT = '__select'
const ACTIONS = '__actions'
const ORDER = '__order'
const stickyEdge = 'sticky z-20 bg-white'
/** Chiều rộng cột checkbox (w-12) để cột ghim bám ngay sau nó. */
const SELECT_WIDTH = '3rem'
const SHADOW_LEFT = 'shadow-[4px_0_6px_-4px_var(--color-scrim)]'
const SHADOW_RIGHT = 'shadow-[-4px_0_6px_-4px_var(--color-scrim)]'
const INTERACTIVE = 'a,button,input,select,textarea,label,[role="menuitem"],[role="checkbox"]'

/**
 * Bảng dữ liệu dùng chung: chỉ hiển thị; phân trang, sắp xếp và lọc làm ở server, trạng thái nằm trên URL.
 * Bố cục (UI-4): đặt trong cha `flex min-h-0 flex-1 flex-col`; thanh lọc và chân trang cố định, thân bảng cuộn trong
 * vùng của nó (dọc và ngang), tiêu đề cột dính khi cuộn dọc.
 */
export function DataTable<T extends RowData>({ caption, columns, rows, total, getRowId, status, isFetching = false, onRetry, url, toolbar, emptyState, onRowOpen, selection, bulkActions, getRowLabel, rowActions, reorder, hidePagination = false, footer, highlightedRowId = null }: DataTableProps<T>) {
  const { t } = useTranslation()
  const { page, pageSize, sort } = url.state
  const { attach: attachScroll, onScroll, left: scrolledLeft, right: scrolledRight } = useHorizontalScroll<HTMLDivElement>()
  const pinnedId = columns[0]?.pinned === 'left' ? columns[0].id : null
  const pinLeft = selection ? SELECT_WIDTH : '0px'
  // Mép cuối của nhóm cột cố định bên trái: cột ghim, hoặc cột checkbox khi không ghim cột nào.
  const leftEdgeShadow = scrolledLeft ? SHADOW_LEFT : ''

  const defs = useMemo<ColumnDef<typeof features, T>[]>(
    () => [
      ...(selection ? [{ id: SELECT, header: '', cell: () => null }] : []),
      ...(reorder ? [{ id: ORDER, header: t('table.orderColumn'), cell: () => null }] : []),
      ...columns.map((c) => ({ id: c.id, header: c.header, cell: ({ row }: { row: { original: T } }) => c.cell(row.original) })),
      ...(rowActions ? [{ id: ACTIONS, header: t('table.actionsColumn'), cell: () => null }] : []),
    ],
    [columns, selection, rowActions, reorder, t],
  )
  const table = useTable({ features, columns: defs, data: rows, getRowId })
  const byId = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns])

  // Dữ liệu đổi làm trang hiện tại vượt trang cuối → về trang cuối (replace, ADMIN-FLOW-19).
  const outOfRange = status === 'ready' && !hidePagination && page > lastPageOf(total, pageSize)
  const { clampTo } = url
  useEffect(() => {
    if (outOfRange) clampTo(total)
  }, [outOfRange, clampTo, total])

  // Cuộn tới dòng được tô sáng; tôn trọng prefers-reduced-motion.
  useEffect(() => {
    if (!highlightedRowId || status !== 'ready') return
    const row = document.querySelector(`tr[data-row-id="${CSS.escape(highlightedRowId)}"]`)
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    row?.scrollIntoView?.({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [highlightedRowId, status])

  const selectedCount = selection?.selected.size ?? 0
  const allSelected = rows.length > 0 && selectedCount === rows.length
  const labelOf = (row: T) => getRowLabel?.(row) ?? getRowId(row)

  const open = (row: T) => onRowOpen?.(row)
  const onRowClick = (e: MouseEvent<HTMLTableRowElement>, row: T) => {
    if (!(e.target as HTMLElement).closest(INTERACTIVE)) open(row)
  }
  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, row: T) => {
    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      open(row)
    }
  }

  let body: ReactNode
  if (status === 'loading' || outOfRange) body = <TableSkeleton rows={8} columns={columns.length} />
  else if (status === 'error') body = <ErrorState onRetry={onRetry} />
  else if (total === 0 || rows.length === 0)
    body = url.hasFilters ? <EmptyState variant="noResults" onClearFilters={url.clearFilters} /> : (emptyState ?? <EmptyState />)
  else {
    body = (
      <table aria-label={caption} aria-busy={isFetching} className={cn('w-full border-separate border-spacing-0 text-left', isFetching && 'opacity-60 transition-opacity')}>
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                if (header.column.id === SELECT)
                  return (
                    <th key={header.id} scope="col" className={cn(stickyEdge, 'top-0 left-0 z-30 w-12 border-b border-gray-200 !bg-gray-100 px-1', !pinnedId && leftEdgeShadow)}>
                      <Checkbox
                          aria-label={t('table.selectAll')}
                          checked={allSelected}
                          indeterminate={selectedCount > 0 && !allSelected}
                          onChange={(e) => selection?.setAll(e.target.checked)}
                        />
                    </th>
                  )
                if (header.column.id === ORDER)
                  return (
                    <th key={header.id} scope="col" className="sticky top-0 z-10 w-36 border-b border-gray-200 bg-gray-100 px-3 py-3 text-caption font-extrabold whitespace-nowrap text-gray-700">
                      {t('table.orderColumn')}
                    </th>
                  )
                if (header.column.id === ACTIONS)
                  return (
                    <th key={header.id} scope="col" className={cn(stickyEdge, 'top-0 right-0 z-30 w-16 border-b border-gray-200 !bg-gray-100 px-4 py-3', scrolledRight && SHADOW_RIGHT)}>
                      <span className="sr-only">{t('table.actionsColumn')}</span>
                    </th>
                  )
                const col = byId.get(header.column.id)!
                const active = sort?.field === col.id
                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={col.sortable ? (active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}
                    style={{ width: col.width, left: col.id === pinnedId ? pinLeft : undefined }}
                    className={cn(
                      'sticky top-0 z-10 border-b border-gray-200 bg-gray-100 px-5 py-3 text-caption font-extrabold whitespace-nowrap text-gray-700',
                      col.align === 'right' && 'text-right',
                      col.id === pinnedId && ['z-30', leftEdgeShadow],
                    )}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        aria-label={t('table.sortBy', { column: col.header })}
                        onClick={() => url.toggleSort(col.id)}
                        className="inline-flex cursor-pointer items-center gap-1 font-extrabold hover:text-blue-700"
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {active ? (
                          sort.dir === 'asc' ? <CaretUp aria-hidden="true" size={12} weight="bold" /> : <CaretDown aria-hidden="true" size={12} weight="bold" />
                        ) : (
                          <CaretUpDown aria-hidden="true" size={12} weight="bold" className="text-gray-400" />
                        )}
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </th>
                )
              })}
            </tr>
          ))}
        </thead>
        <ReorderBody ids={rows.map((r) => getRowId(r))} reorder={reorder}>
          {table.getRowModel().rows.map((row) => (
            <RowTag
              key={row.id}
              id={row.id}
              sortable={!!reorder}
              tabIndex={onRowOpen ? 0 : undefined}
              onClick={onRowOpen ? (e) => onRowClick(e, row.original) : undefined}
              onKeyDown={onRowOpen ? (e) => onRowKey(e, row.original) : undefined}
              data-row-id={row.id}
              aria-current={row.id === highlightedRowId ? 'true' : undefined}
              data-highlighted={row.id === highlightedRowId || undefined}
              className={cn('transition-colors duration-300 ease-out', selection?.selected.has(row.id) || row.id === highlightedRowId ? 'bg-blue-50 hover:bg-blue-50' : 'hover:bg-blue-50/50', onRowOpen && 'cursor-pointer focus-visible:bg-blue-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-500')}
            >
              {row.getAllCells().map((cell) => {
                const picked = selection?.selected.has(row.id) ?? false
                if (cell.column.id === ORDER)
                  return (
                    <td key={cell.id} className="border-b border-gray-100 px-3 py-1.5">
                      <ReorderCell id={row.id} name={labelOf(row.original)} />
                    </td>
                  )
                if (cell.column.id === SELECT)
                  return (
                    <td key={cell.id} className={cn(stickyEdge, 'left-0 z-10 border-b border-gray-100 px-1 py-1.5', picked && '!bg-blue-50', !pinnedId && leftEdgeShadow)}>
                      <Checkbox aria-label={t('table.selectRow', { name: labelOf(row.original) })} checked={picked} onChange={() => selection?.toggle(row.id)} />
                    </td>
                  )
                if (cell.column.id === ACTIONS) {
                  const items = rowActions?.(row.original)
                  return (
                    <td key={cell.id} className={cn(stickyEdge, 'right-0 z-10 border-b border-gray-100 px-3 py-1.5', picked && '!bg-blue-50', scrolledRight && SHADOW_RIGHT)}>
                      {items ? <RowActions name={labelOf(row.original)}>{items}</RowActions> : null}
                    </td>
                  )
                }
                const col = byId.get(cell.column.id)!
                const content = flexRender(cell.column.columnDef.cell, cell.getContext())
                return (
                  <td
                    key={cell.id}
                    style={{ maxWidth: col.truncate ? col.width : undefined, left: col.id === pinnedId ? pinLeft : undefined }}
                    className={cn(
                      'border-b border-gray-100 px-5 py-1.5 align-middle',
                      col.align === 'right' && 'text-right',
                      col.id === pinnedId && [stickyEdge, 'z-10 transition-colors duration-300 ease-out', picked || row.id === highlightedRowId ? '!bg-blue-50' : '', leftEdgeShadow],
                    )}
                  >
                    {col.truncate ? (
                      <span className="block truncate" title={col.titleText?.(row.original)}>
                        {content}
                      </span>
                    ) : (
                      content
                    )}
                  </td>
                )
              })}
            </RowTag>
          ))}
        </ReorderBody>
      </table>
    )
  }

  const showFooter = status === 'ready' && total > 0 && !outOfRange && !hidePagination
  return (
    <section data-slot="data-table" className="flex min-h-80 min-w-0 flex-1 flex-col px-7 py-5">
      {toolbar}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {selection && selectedCount > 0 ? (
          <BulkActionBar count={selectedCount} onClear={selection.clear}>
            {bulkActions}
          </BulkActionBar>
        ) : null}
        <div ref={attachScroll} onScroll={onScroll} className="min-h-0 flex-1 overflow-auto">
          {body}
        </div>
        {status === 'ready' && total > 0 && hidePagination && footer ? <div className="shrink-0 border-t border-gray-100 px-5 py-3 font-semibold text-gray-500">{footer}</div> : null}
        {showFooter ? <Pagination page={page} pageSize={pageSize} total={total} onPage={url.setPage} onPageSize={url.setPageSize} /> : null}
      </div>
    </section>
  )
}

/** `<tbody>` có (hoặc không có) ngữ cảnh kéo thả. */
function ReorderBody({ ids, reorder, children }: { ids: string[]; reorder?: ReorderConfig; children: ReactNode }) {
  const body = <tbody>{children}</tbody>
  return reorder ? (
    <ReorderProvider ids={ids} config={reorder}>
      {body}
    </ReorderProvider>
  ) : (
    body
  )
}

/** `<tr>` thường hoặc `<tr>` sắp xếp được. */
function RowTag({ id, sortable, ...props }: { id: string; sortable: boolean } & ComponentProps<'tr'>) {
  return sortable ? <SortableTr id={id} {...props} /> : <tr {...props} />
}
