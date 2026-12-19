import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { vi as t } from '@/test/viText'
import { DataTableToolbar } from './DataTableToolbar'

const schema: TableUrlSchema = { selects: { status: ['active', 'suspended'] }, dateRange: true, period: true }
const seen = { search: '' }
const report = (value: string) => void (seen.search = value)

function Harness() {
  const url = useTableUrlState(schema)
  report(useLocation().search)
  return <DataTableToolbar url={url} searchLabel="Tìm tài khoản" dateRange periods selects={[{ key: 'status', label: 'Trạng thái', allLabel: 'Tất cả', options: [{ value: 'active', label: 'Đang hoạt động' }] }]} />
}

function setup(initial = '/') {
  const router = createMemoryRouter([{ path: '/', element: <Harness /> }], { initialEntries: [initial] })
  render(<RouterProvider router={router} />)
  return { router, user: userEvent.setup({ delay: null }) }
}

describe('DataTableToolbar', () => {
  afterEach(() => vi.useRealTimers())

  it('ô tìm debounce 300 ms, trim, về trang 1; chỉ khoảng trắng thì không tính là bộ lọc', async () => {
    vi.useFakeTimers()
    setup('/?page=3')
    const input = screen.getByLabelText('Tìm tài khoản')
    fireEvent.change(input, { target: { value: ' ha ' } })
    expect(seen.search).toBe('?page=3')
    await act(() => vi.advanceTimersByTimeAsync(299))
    expect(seen.search).toBe('?page=3')
    await act(() => vi.advanceTimersByTimeAsync(2))
    expect(seen.search).toBe('?q=ha')
    expect(screen.getByRole('button', { name: t('state.noResults.clear') })).toBeInTheDocument()
    fireEvent.change(input, { target: { value: '   ' } })
    await act(() => vi.advanceTimersByTimeAsync(400))
    expect(seen.search).toBe('')
    expect(screen.queryByRole('button', { name: t('state.noResults.clear') })).not.toBeInTheDocument()
  })

  it('Xóa bộ lọc chỉ hiện khi có bộ lọc; xóa cả chữ trong ô tìm', async () => {
    const { user } = setup('/?q=abc&status=active')
    expect(screen.getByLabelText('Tìm tài khoản')).toHaveValue('abc')
    expect(screen.getByLabelText('Trạng thái')).toHaveValue('active')
    await user.click(screen.getByRole('button', { name: t('state.noResults.clear') }))
    expect(seen.search).toBe('')
    expect(screen.getByLabelText('Tìm tài khoản')).toHaveValue('')
    expect(screen.queryByRole('button', { name: t('state.noResults.clear') })).not.toBeInTheDocument()
  })

  it('Back khôi phục chữ trong ô tìm theo URL', async () => {
    const { router, user } = setup('/?q=abc')
    await user.selectOptions(screen.getByLabelText('Trạng thái'), 'active')
    expect(seen.search).toBe('?q=abc&status=active')
    await act(() => router.navigate(-1))
    expect(screen.getByLabelText('Trạng thái')).toHaveValue('')
    expect(screen.getByLabelText('Tìm tài khoản')).toHaveValue('abc')
  })

  it('khoảng ngày hợp lệ: không hiện dòng nhắc lại khoảng ngày dưới hai ô', () => {
    setup('/?from=2026-11-01&to=2026-11-30')
    expect(screen.getByLabelText(t('table.dateFrom'))).toHaveValue('2026-11-01')
    expect(screen.queryByText(/01\/11\/2026/)).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('từ > đến: báo lỗi dưới ô, không ghi lên URL, giữ bộ lọc hợp lệ gần nhất', () => {
    setup('/?from=2026-11-01&to=2026-11-10')
    fireEvent.change(screen.getByLabelText(t('table.dateFrom')), { target: { value: '2026-11-20' } })
    expect(screen.getByRole('alert')).toHaveTextContent(t('table.rangeError.order'))
    expect(screen.getByLabelText(t('table.dateFrom'))).toHaveAttribute('aria-invalid', 'true')
    expect(seen.search).toBe('?from=2026-11-01&to=2026-11-10')
    // sửa lại cho hợp lệ thì ghi lên URL và hết lỗi
    fireEvent.change(screen.getByLabelText(t('table.dateTo')), { target: { value: '2026-11-25' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(seen.search).toBe('?from=2026-11-20&to=2026-11-25')
  })

  it('ngày tương lai: báo lỗi, không ghi lên URL', () => {
    setup('/')
    fireEvent.change(screen.getByLabelText(t('table.dateTo')), { target: { value: '2999-01-01' } })
    expect(screen.getByRole('alert')).toHaveTextContent(t('table.rangeError.future'))
    expect(seen.search).toBe('')
  })

  it('đổi ngày hợp lệ ghi lên URL và về trang 1', () => {
    setup('/?page=2')
    fireEvent.change(screen.getByLabelText(t('table.dateFrom')), { target: { value: '2026-11-01' } })
    expect(seen.search).toBe('?from=2026-11-01')
  })

  describe('kỳ nhanh', () => {
    afterEach(() => vi.useRealTimers())
    const NOW = Date.parse('2026-12-03T05:00:00Z')

    it('bốn nút Ngày, Tuần, Tháng, Năm; bấm đặt khoảng ngày và nút được nhấn; bấm lại bỏ kỳ', async () => {
      vi.useFakeTimers({ toFake: ['Date'], now: NOW })
      const { user } = setup('/')
      const group = screen.getByRole('group', { name: t('table.period.label') })
      expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Ngày', 'Tuần', 'Tháng', 'Năm'])
      await user.click(within(group).getByRole('button', { name: 'Tuần' }))
      expect(seen.search).toBe('?from=2026-11-27&to=2026-12-03&period=week')
      expect(within(group).getByRole('button', { name: 'Tuần' })).toHaveAttribute('aria-pressed', 'true')
      expect(within(group).getByRole('button', { name: 'Ngày' })).toHaveAttribute('aria-pressed', 'false')
      expect(screen.getByLabelText(t('table.dateFrom'))).toHaveValue('2026-11-27')
      expect(screen.getByLabelText(t('table.dateTo'))).toHaveValue('2026-12-03')
      await user.click(within(group).getByRole('button', { name: 'Tuần' }))
      expect(seen.search).toBe('')
      expect(screen.getByLabelText(t('table.dateFrom'))).toHaveValue('')
    })

    it('sửa ngày bằng tay thì bỏ chọn kỳ; Xóa bộ lọc bỏ cả kỳ', async () => {
      vi.useFakeTimers({ toFake: ['Date'], now: NOW })
      const { user } = setup('/?period=month&from=2026-11-04&to=2026-12-03')
      const group = screen.getByRole('group', { name: t('table.period.label') })
      expect(within(group).getByRole('button', { name: 'Tháng' })).toHaveAttribute('aria-pressed', 'true')
      fireEvent.change(screen.getByLabelText(t('table.dateFrom')), { target: { value: '2026-11-10' } })
      expect(seen.search).toBe('?from=2026-11-10&to=2026-12-03')
      expect(within(group).getByRole('button', { name: 'Tháng' })).toHaveAttribute('aria-pressed', 'false')
      await user.click(within(group).getByRole('button', { name: 'Năm' }))
      expect(seen.search).toContain('period=year')
      await user.click(screen.getByRole('button', { name: t('state.noResults.clear') }))
      expect(seen.search).toBe('')
      expect(within(group).getByRole('button', { name: 'Năm' })).toHaveAttribute('aria-pressed', 'false')
    })

    it('mỗi nút có gợi ý khoảng ngày (title)', () => {
      setup('/')
      expect(screen.getByRole('button', { name: 'Năm' })).toHaveAttribute('title', t('table.period.hint.year'))
    })
  })

  it('dateLabels thay nhãn của hai ô ngày (nói rõ ngày nào)', () => {
    function Labeled() {
      const url = useTableUrlState(schema)
      return <DataTableToolbar url={url} searchLabel="Tìm" dateRange dateLabels={{ from: 'Đăng ký từ ngày', to: 'Đăng ký đến ngày' }} />
    }
    const router = createMemoryRouter([{ path: '/', element: <Labeled /> }])
    render(<RouterProvider router={router} />)
    expect(screen.getByLabelText('Đăng ký từ ngày')).toHaveAttribute('type', 'date')
    expect(screen.getByLabelText('Đăng ký đến ngày')).toHaveAttribute('type', 'date')
    expect(screen.queryByLabelText(t('table.dateFrom'))).not.toBeInTheDocument()
  })
})

describe('DataTableToolbar không có ô tìm', () => {
  it('bỏ searchLabel thì không có ô tìm nhưng bộ lọc và khoảng ngày vẫn hoạt động', async () => {
    function NoSearch() {
      const url = useTableUrlState(schema)
      report(useLocation().search)
      return <DataTableToolbar url={url} dateRange selects={[{ key: 'status', label: 'Trạng thái', allLabel: 'Tất cả', options: [{ value: 'active', label: 'Đang hoạt động' }] }]} />
    }
    const router = createMemoryRouter([{ path: '/', element: <NoSearch /> }])
    render(<RouterProvider router={router} />)
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Trạng thái'), 'active')
    expect(seen.search).toBe('?status=active')
  })
})
