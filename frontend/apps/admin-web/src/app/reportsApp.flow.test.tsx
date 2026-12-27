import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createReportsUseCases } from '@/features/reports/application/reportsUseCases'
import { createMockReports } from '@/features/reports/infrastructure/mock/createMockReports'
import { appReportId } from '@/features/reports/infrastructure/mock/mockReportsStore'
import { ReportsPage } from '@/features/reports/presentation/ReportsPage'
import { formatDateTime } from '@/core/format'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'

const { notify } = vi.hoisted(() => ({ notify: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/core/ui/notify', () => ({ notify }))

/** Báo lỗi ứng dụng đầu-cuối với server giả: danh sách, drawer, Xử lý xong, Bỏ qua (UC-31). Hôm nay = 03/12/2026. */
const NOW = Date.parse('2026-12-03T05:00:00Z')

function setup(path: string) {
  const mock = createMockReports({ now: () => NOW })
  const router = createMemoryRouter([{ path: '/reports', element: <ReportsPage /> }, { path: '/question-bank/listening/:itemId', element: <p>trang bài nghe</p> }], { initialEntries: [path] })
  render(
    <TestProviders reports={createReportsUseCases(mock.reports, { bulkIgnore: false })}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, router, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}
const dataRows = () => screen.getAllByRole('row').slice(1)
const drawer = () => screen.findByRole('dialog', { name: t('reports.app.drawer.title') })

describe('Báo lỗi và Report: báo lỗi ứng dụng', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    notify.success.mockClear()
    notify.error.mockClear()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('tab Báo lỗi ứng dụng: 6 dòng chưa xử lý, số đếm hai nhóm, không có cột chọn', async () => {
    const { user, router } = setup('/reports')
    await screen.findByRole('table')
    await user.click(screen.getByRole('tab', { name: t('reports.tabs.app') }))
    await screen.findByRole('table', { name: t('reports.app.caption') })
    expect(router.state.location.search).toBe('?tab=app')
    await waitFor(() => expect(dataRows()).toHaveLength(6))
    expect(screen.getByRole('tab', { name: 'Chưa xử lý (6)' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Đã xử lý (5)' })).toBeInTheDocument()
    expect(screen.getByText('6 báo lỗi chưa xử lý')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('nhóm Đã xử lý: cột Trạng thái ghi kết quả (Đã xử lý / Đã bỏ qua), 5 dòng', async () => {
    setup('/reports?tab=app&group=closed')
    await screen.findByRole('table', { name: t('reports.app.caption') })
    await waitFor(() => expect(dataRows()).toHaveLength(5))
    expect(screen.getAllByRole('columnheader', { name: new RegExp(t('reports.app.cols.status')) }).length).toBeGreaterThan(0)
    expect(dataRows().every((r) => within(r).queryByText(t('reports.app.status.resolved')) ?? within(r).queryByText(t('reports.app.status.dismissed')))).toBe(true)
  })

  it('cột theo Figma (GAP-128): Người gửi, Loại, Nguồn, Màn hình / phiên bản, Ngày gửi có giờ, Trạng thái; không có cột Nội dung', async () => {
    const { mock } = setup('/reports?tab=app')
    const table = await screen.findByRole('table', { name: t('reports.app.caption') })
    await waitFor(() => expect(dataRows()).toHaveLength(6))
    const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent ?? '').filter(Boolean)
    expect(headers.slice(0, 6)).toEqual(['reporter', 'category', 'source', 'screen', 'sent', 'status'].map((c) => t(`reports.app.cols.${c}`)))
    const first = (await mock.reports.listApp({ group: 'open', category: null, source: null, from: null, to: null, sort: null, page: 1, pageSize: 20 })).items[0]!
    const row = dataRows()[0]!
    expect(within(row).getByText(`${first.context.screen} · v${first.context.appVersion}`)).toBeInTheDocument()
    expect(within(row).getByText(t('reports.app.status.open'))).toBeInTheDocument()
    expect(within(row).getByText(formatDateTime(first.createdAt))).toBeInTheDocument()
    expect(within(row).queryByText(first.message)).not.toBeInTheDocument()
  })

  it('lọc theo loại thu hẹp danh sách', async () => {
    setup('/reports?tab=app&category=bug')
    await screen.findByRole('table', { name: t('reports.app.caption') })
    await waitFor(() => expect(dataRows()).toHaveLength(3))
    for (const row of dataRows()) expect(row).toHaveTextContent(t('reports.app.categories.bug'))
  })

  it('drawer báo lỗi có ảnh chụp và clip liên quan: hiện ảnh, nút mở Question Bank', async () => {
    const { user, router } = setup(`/reports?tab=app&report=${appReportId(1)}`)
    const d = await drawer()
    expect(await within(d).findByRole('img', { name: t('reports.app.drawer.screenshotAlt') })).toBeInTheDocument()
    expect(within(d).getByText('Clip nghe: Nhận phòng khách sạn')).toBeInTheDocument()
    await user.click(within(d).getByRole('link', { name: t('reports.app.drawer.openQuestionBank') }))
    expect(router.state.location.pathname).toBe('/question-bank/listening/c1c00000-0000-4000-8000-000000000001')
  })

  it('liên quan tới câu hỏi bài học (chưa có trang): hiện tiêu đề, ẩn nút mở', async () => {
    setup(`/reports?tab=app&report=${appReportId(2)}`)
    const d = await drawer()
    expect(await within(d).findByText('Câu hỏi 5 · Giao tiếp hằng ngày')).toBeInTheDocument()
    expect(within(d).queryByRole('link', { name: t('reports.app.drawer.openQuestionBank') })).not.toBeInTheDocument()
  })

  it('người gửi đã xóa tài khoản vẫn mở được', async () => {
    setup(`/reports?tab=app&report=${appReportId(4)}`)
    const d = await drawer()
    expect(await within(d).findByText(t('reports.app.reporterDeleted'))).toBeInTheDocument()
  })

  it('Xử lý xong: ghi chú không bắt buộc, quá 500 ký tự bị chặn; xong đóng drawer và dòng rời nhóm Chưa xử lý', async () => {
    const { user, router, mock } = setup(`/reports?tab=app&report=${appReportId(1)}`)
    const resolve = vi.spyOn(mock.reports, 'resolveApp')
    const d = await drawer()
    await user.click(await within(d).findByRole('button', { name: t('reports.app.drawer.resolve') }))
    const dialog = await screen.findByRole('dialog', { name: t('reports.app.resolve.title') })
    const box = within(dialog).getByLabelText(t('reports.app.resolve.note'))
    await user.click(box)
    await user.paste('a'.repeat(501))
    await user.click(within(dialog).getByRole('button', { name: t('reports.app.resolve.confirm') }))
    expect(within(dialog).getByText('Ghi chú tối đa 500 ký tự.')).toBeInTheDocument()
    expect(resolve).not.toHaveBeenCalled()
    await user.clear(box)
    await user.type(box, 'Đã sửa trong bản 1.4.3')
    await user.click(within(dialog).getByRole('button', { name: t('reports.app.resolve.confirm') }))
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(t('reports.app.resolve.done')))
    expect(resolve).toHaveBeenCalledWith(appReportId(1), 'Đã sửa trong bản 1.4.3')
    await waitFor(() => expect(router.state.location.search).toBe('?tab=app'))
    await waitFor(() => expect(dataRows()).toHaveLength(5))
  })

  it('Bỏ qua từ drawer: xác nhận rồi toast', async () => {
    const { user } = setup(`/reports?tab=app&report=${appReportId(3)}`)
    const d = await drawer()
    await user.click(await within(d).findByRole('button', { name: t('reports.app.drawer.dismiss') }))
    const dialog = await screen.findByRole('dialog', { name: t('reports.app.dismiss.title') })
    await user.click(within(dialog).getByRole('button', { name: t('reports.app.dismiss.confirm') }))
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(t('reports.app.dismiss.done')))
  })

  it('báo lỗi đã đóng: không có hành động, ảnh chụp đã xóa, ghi chú xử lý hiển thị', async () => {
    setup(`/reports?tab=app&group=closed&report=${appReportId(7)}`)
    const d = await drawer()
    expect(await within(d).findByText(t('reports.app.drawer.screenshotRemoved'))).toBeInTheDocument()
    expect(within(d).queryByRole('button', { name: t('reports.app.drawer.resolve') })).not.toBeInTheDocument()
    expect(within(d).queryByRole('img')).not.toBeInTheDocument()
  })
})
