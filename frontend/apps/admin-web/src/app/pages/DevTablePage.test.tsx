import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { vi as t } from '@/test/viText'
import DevTablePage from './DevTablePage'
import { queryDemo } from './devTableServer'

vi.mock('./devTableServer', async (importActual) => {
  const actual = await importActual<typeof import('./devTableServer')>()
  return { ...actual, queryDemo: vi.fn((q: Parameters<typeof actual.queryDemo>[0]) => actual.queryDemo({ ...q, delayMs: 0 })) }
})

beforeEach(() => vi.mocked(queryDemo).mockClear())

function setup(initial = '/dev/table') {
  const router = createMemoryRouter([{ path: '/dev/table', element: <DevTablePage /> }], { initialEntries: [initial] })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { router, user: userEvent.setup() }
}

describe('DevTablePage', () => {
  it('hiện 20 dòng đầu và "Hiển thị 1–20 trên 126"', async () => {
    setup()
    expect(await screen.findByText(t('table.range', { from: '1', to: '20', total: '126' }))).toBeInTheDocument()
  })
  it('giả lập lỗi → ErrorState Thử lại; tắt giả lập rồi Thử lại → có dữ liệu', async () => {
    const { user } = setup()
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: 'Giả lập lỗi' }))
    expect(await screen.findByText(t('state.error.title'))).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Giả lập lỗi' }))
    expect(await screen.findByRole('table')).toBeInTheDocument()
  })
  it('khoảng ngày sai: báo lỗi, không gọi server thêm, giữ nguyên kết quả và không hiện "không có kết quả"', async () => {
    setup('/dev/table?from=2026-11-01&to=2026-11-10')
    await screen.findByRole('table')
    const calls = vi.mocked(queryDemo).mock.calls.length
    fireEvent.change(screen.getByLabelText(t('table.dateFrom')), { target: { value: '2026-11-20' } })
    expect(screen.getByRole('alert')).toHaveTextContent(t('table.rangeError.order'))
    expect(vi.mocked(queryDemo).mock.calls.length).toBe(calls)
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.queryByText(t('state.noResults.title'))).not.toBeInTheDocument()
  })
  it('giả lập rỗng → trạng thái chưa có dữ liệu', async () => {
    const { user } = setup()
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: 'Giả lập rỗng' }))
    expect(await screen.findByText(t('state.empty.title'))).toBeInTheDocument()
  })
})
