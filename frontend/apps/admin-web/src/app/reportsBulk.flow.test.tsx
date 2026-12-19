import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createReportsUseCases } from '@/features/reports/application/reportsUseCases'
import { createMockReports } from '@/features/reports/infrastructure/mock/createMockReports'
import { ReportsPage } from '@/features/reports/presentation/ReportsPage'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'

const { notify } = vi.hoisted(() => ({ notify: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/core/ui/notify', () => ({ notify }))

/** Bỏ qua hàng loạt Report người dùng (UC-29 A1): chỉ ở mock; chế độ API thật không có cột chọn (API-33). Hôm nay = 03/12/2026. */
const NOW = Date.parse('2026-12-03T05:00:00Z')

function setup(path: string, bulkIgnore: boolean) {
  const mock = createMockReports({ now: () => NOW })
  const router = createMemoryRouter([{ path: '/reports', element: <ReportsPage /> }], { initialEntries: [path] })
  render(
    <TestProviders reports={createReportsUseCases(mock.reports, { bulkIgnore })}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}
const dataRows = () => screen.getAllByRole('row').slice(1)
const bulkBar = () => screen.getByRole('region', { name: t('table.bulkBar') })

describe('Báo lỗi và Report: bỏ qua hàng loạt', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    notify.success.mockClear()
    notify.error.mockClear()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('mock: chọn ba dòng hiện thanh hàng loạt, xác nhận rồi toast, ba dòng rời nhóm Chưa xử lý và bỏ chọn', async () => {
    const { user } = setup('/reports', true)
    await screen.findByRole('table')
    const boxes = screen.getAllByRole('checkbox').filter((b) => b.getAttribute('aria-label') !== t('table.selectAll'))
    for (const b of boxes.slice(0, 3)) await user.click(b)
    await user.click(within(bulkBar()).getByRole('button', { name: t('reports.drawer.ignore') }))
    const dialog = await screen.findByRole('dialog', { name: 'Bỏ qua 3 report?' })
    await user.click(within(dialog).getByRole('button', { name: t('reports.ignore.confirm') }))
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Đã bỏ qua 3 report.'))
    await waitFor(() => expect(dataRows()).toHaveLength(11))
    expect(screen.queryByRole('region', { name: t('table.bulkBar') })).not.toBeInTheDocument()
  })

  it('nhóm Đã xử lý không có cột chọn', async () => {
    setup('/reports?group=closed', true)
    await screen.findByRole('table')
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('chế độ API thật: không có cột chọn, không có thanh hàng loạt', async () => {
    setup('/reports', false)
    await screen.findByRole('table')
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})
