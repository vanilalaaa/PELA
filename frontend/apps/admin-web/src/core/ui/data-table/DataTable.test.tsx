import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { vi as t } from '@/test/viText'
import { DataTable, type Column, type DataTableProps } from './DataTable'

interface Row {
  id: string
  name: string
  note: string
}
const schema: TableUrlSchema = { sortable: ['name'], defaultSort: { field: 'name', dir: 'desc' }, selects: { status: ['a', 'b'] } }
const columns: Column<Row>[] = [
  { id: 'name', header: 'Tên', cell: (r) => r.name, sortable: true },
  { id: 'note', header: 'Ghi chú', cell: (r) => r.note, truncate: true, width: '10rem', titleText: (r) => r.note },
  { id: 'act', header: 'Thao tác', cell: (r) => <button type="button">mở {r.id}</button> },
]
const make = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, name: `Tên ${i + 1}`, note: `Ghi chú rất dài số ${i + 1}` }))

type Extra = Partial<Pick<DataTableProps<Row>, 'status' | 'isFetching' | 'onRetry' | 'onRowOpen' | 'emptyState' | 'rowActions'>> & { rows?: Row[]; total?: number }
const seen = { search: '' }
const report = (value: string) => void (seen.search = value)

function Harness({ rows = make(20), total = 126, status = 'ready', ...rest }: Extra) {
  const url = useTableUrlState(schema)
  report(useLocation().search)
  return <DataTable caption="Bảng thử" columns={columns} rows={rows} total={total} getRowId={(r) => r.id} status={status} url={url} {...rest} />
}

function setup(extra: Extra = {}, initial = '/') {
  const router = createMemoryRouter([{ path: '/', element: <Harness {...extra} /> }], { initialEntries: [initial] })
  render(<RouterProvider router={router} />)
  return { router, user: userEvent.setup() }
}

describe('DataTable: trạng thái', () => {
  it('đang tải → skeleton, không có bảng', () => {
    setup({ status: 'loading', rows: [] })
    expect(screen.getByLabelText(t('state.table.loading'))).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
  it('lỗi → ErrorState có Thử lại, không hiện dữ liệu cũ', async () => {
    const onRetry = vi.fn()
    const { user } = setup({ status: 'error', onRetry })
    expect(screen.getByRole('alert')).toHaveTextContent(t('state.error.title'))
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByText('Tên 1')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('common.retry') }))
    expect(onRetry).toHaveBeenCalled()
  })
  it('chưa có dữ liệu (không bộ lọc) → empty, có thể thay bằng emptyState của trang', () => {
    setup({ rows: [], total: 0 })
    expect(screen.getByText(t('state.empty.title'))).toBeInTheDocument()
  })
  it('có bộ lọc mà không có kết quả → noResults, Xóa bộ lọc bỏ bộ lọc khỏi URL', async () => {
    const { user } = setup({ rows: [], total: 0 }, '/?q=zzz&status=a')
    expect(screen.getByText(t('state.noResults.title'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('state.noResults.clear') }))
    expect(seen.search).toBe('')
    expect(screen.getByText(t('state.empty.title'))).toBeInTheDocument()
  })
  it('đang tải lại khi có dữ liệu cũ: giữ bảng, làm mờ, không skeleton', () => {
    setup({ isFetching: true })
    const table = screen.getByRole('table', { name: 'Bảng thử' })
    expect(table).toHaveAttribute('aria-busy', 'true')
    expect(table.className).toContain('opacity-60')
    expect(screen.queryByLabelText(t('state.table.loading'))).not.toBeInTheDocument()
  })
})

describe('DataTable: phân trang', () => {
  it('hiển thị khoảng và tổng kiểu 1.250, số trang rút gọn', () => {
    setup({ total: 1250 }, '/?page=6')
    expect(screen.getByText(t('table.range', { from: '101', to: '120', total: '1.250' }))).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: t('table.pagination') })
    expect(within(nav).getByRole('button', { name: t('table.page', { page: 6 }) })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getAllByText('…')).toHaveLength(2)
  })
  it('trang cuối khớp tổng: 126 dòng → 7 trang, trang 7 hiện 121–126', () => {
    setup({ total: 126, rows: make(6) }, '/?page=7')
    expect(screen.getByText(t('table.range', { from: '121', to: '126', total: '126' }))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('table.next') })).toBeDisabled()
  })
  it('bấm trang sau, đổi cỡ trang → URL đổi và về trang 1', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: t('table.next') }))
    expect(seen.search).toBe('?page=2')
    await user.selectOptions(screen.getByLabelText(t('table.pageSize')), '50')
    expect(seen.search).toBe('?pageSize=50')
  })
  it('trang vượt tổng (dữ liệu đổi) → về trang cuối bằng replace', () => {
    setup({ total: 126, rows: make(0) }, '/?page=9')
    expect(seen.search).toBe('?page=7')
  })
})

describe('DataTable: sắp xếp', () => {
  it('chỉ cột khai báo sortable có nút; aria-sort đúng; vòng tăng → giảm → mặc định', async () => {
    const { user } = setup()
    expect(screen.queryByRole('button', { name: t('table.sortBy', { column: 'Ghi chú' }) })).not.toBeInTheDocument()
    const th = screen.getByRole('columnheader', { name: /Tên/ })
    expect(th).toHaveAttribute('aria-sort', 'descending')
    expect(screen.getByRole('columnheader', { name: 'Ghi chú' })).not.toHaveAttribute('aria-sort')
    const btn = () => screen.getByRole('button', { name: t('table.sortBy', { column: 'Tên' }) })
    await user.click(btn())
    expect(seen.search).toBe('?sort=name%3Aasc')
    expect(th).toHaveAttribute('aria-sort', 'ascending')
    await user.click(btn())
    expect(seen.search).toBe('')
    expect(th).toHaveAttribute('aria-sort', 'descending')
  })
})

describe('DataTable: menu thao tác của dòng', () => {
  it('rowActions trả null thì dòng đó không có nút menu; dòng khác vẫn có', () => {
    setup({ rows: make(2), total: 2, rowActions: (r) => (r.id === 'r1' ? null : <span>mục</span>) })
    const first = screen.getByText('Tên 1').closest('tr')!
    const second = screen.getByText('Tên 2').closest('tr')!
    expect(within(first).queryByRole('button', { name: t('table.rowActions', { name: 'r1' }) })).not.toBeInTheDocument()
    expect(within(second).getByRole('button', { name: t('table.rowActions', { name: 'r2' }) })).toBeInTheDocument()
  })
})

describe('DataTable: dòng', () => {
  it('Enter hoặc bấm dòng mở chi tiết; nút trong ô không mở', async () => {
    const onRowOpen = vi.fn()
    const { user } = setup({ onRowOpen })
    const row = screen.getByRole('row', { name: /Tên 1\b/ })
    row.focus()
    await user.keyboard('{Enter}')
    expect(onRowOpen).toHaveBeenCalledTimes(1)
    expect(onRowOpen.mock.calls[0]![0]).toMatchObject({ id: 'r1' })
    await user.click(screen.getByText('Tên 2'))
    expect(onRowOpen).toHaveBeenCalledTimes(2)
    await user.click(screen.getByRole('button', { name: 'mở r3' }))
    expect(onRowOpen).toHaveBeenCalledTimes(2)
  })
  it('không có onRowOpen: dòng không nhận focus', () => {
    setup()
    expect(screen.getByRole('row', { name: /Tên 1\b/ })).not.toHaveAttribute('tabindex')
  })
  it('chữ dài bị cắt có title đầy đủ', () => {
    setup()
    expect(screen.getByTitle('Ghi chú rất dài số 1')).toHaveClass('truncate')
  })
})
