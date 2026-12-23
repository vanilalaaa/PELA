import data from '@pela/fixtures/mock/reports-admin.json'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createReportsUseCases } from '@/features/reports/application/reportsUseCases'
import { createMockReports, type MockReports } from '@/features/reports/infrastructure/mock/createMockReports'
import { userReportId } from '@/features/reports/infrastructure/mock/mockReportsStore'
import { ReportsPage } from '@/features/reports/presentation/ReportsPage'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'

/** Danh sách Report người dùng đầu-cuối với server giả (app/ vì nối hạ tầng mock vào giao diện). Hôm nay = 03/12/2026. */
const NOW = Date.parse('2026-12-03T05:00:00Z')
const name = (ref: string) => data.accounts.find((a) => a.ref === ref)!.fullName

function setup(path = '/reports', opts: { mock?: MockReports; bulkIgnore?: boolean } = {}) {
  const mock = opts.mock ?? createMockReports({ now: () => NOW })
  const router = createMemoryRouter([{ path: '/reports', element: <ReportsPage /> }, { path: '/learners/:userId', element: <p>trang tài khoản</p> }], { initialEntries: [path] })
  render(
    <TestProviders reports={createReportsUseCases(mock.reports, { bulkIgnore: opts.bulkIgnore ?? false })}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, router, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}
const dataRows = () => screen.getAllByRole('row').slice(1)
const rowWith = (text: string) => dataRows().find((r) => r.textContent?.includes(text))!

describe('Báo lỗi và Report: danh sách Report người dùng', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: NOW }))
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('URL có sắp xếp ngoài enum openapi (?sort=reason:asc) bị bỏ, bảng vẫn tải 14 dòng; chỉ cột Ngày gửi sắp xếp được', async () => {
    const mock = createMockReports({ now: () => NOW })
    const list = vi.spyOn(mock.reports, 'listUser')
    setup('/reports?sort=reason%3Aasc', { mock })
    await screen.findByRole('table', { name: t('reports.user.caption') })
    expect(dataRows()).toHaveLength(14)
    expect(list.mock.calls.every(([q]) => q.sort === null || q.sort.field === 'createdAt')).toBe(true)
    expect(screen.getByRole('button', { name: t('table.sortBy', { column: t('reports.user.cols.sent') }) })).toBeInTheDocument()
    for (const col of ['reporter', 'target', 'reason'] as const) {
      expect(screen.queryByRole('button', { name: t('table.sortBy', { column: t(`reports.user.cols.${col}`) }) })).not.toBeInTheDocument()
    }
  })

  it('Chưa xử lý: tiêu đề, hai tab, số đếm hai nhóm, 14 dòng mới nhất lên đầu, không có ô tìm', async () => {
    setup()
    expect(await screen.findByRole('table', { name: t('reports.user.caption') })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: t('pages.reports') })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: t('reports.tabs.user') })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: t('reports.tabs.app') })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Chưa xử lý (14)' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Đã xử lý (12)' })).toBeInTheDocument()
    expect(screen.getByText('14 report chưa xử lý')).toBeInTheDocument()
    for (const col of ['reporter', 'target', 'sent', 'reason'] as const) expect(screen.getAllByRole('columnheader', { name: new RegExp(t(`reports.user.cols.${col}`)) }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('columnheader', { name: t('reports.user.cols.result') })).not.toBeInTheDocument()
    // Hai nhóm Chưa xử lý / Đã xử lý nằm cùng hàng với hai tab loại report.
    expect(screen.getByRole('tablist', { name: t('reports.tabs.label') }).parentElement?.parentElement).toBe(screen.getByRole('tablist', { name: t('reports.groups.label') }).parentElement?.parentElement)
    expect(dataRows()).toHaveLength(14)
    expect(dataRows()[0]).toHaveTextContent(name('sample:2'))
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('người bị report hiện đúng trạng thái hiện tại: đang bị đình chỉ kèm hạn hoặc vĩnh viễn, chờ xóa', async () => {
    setup()
    await screen.findByRole('table')
    expect(rowWith(name('seed:8'))).toHaveTextContent('Đang bị đình chỉ đến 09/12/2026')
    expect(rowWith(name('sample:12'))).toHaveTextContent('Đang bị đình chỉ vĩnh viễn')
    expect(rowWith(name('sample:18'))).toHaveTextContent('Tài khoản đang chờ xóa')
    expect(rowWith(name('sample:9'))).not.toHaveTextContent('đình chỉ')
  })

  it('Đã xử lý: cột kết quả, "Xem tài khoản" cho tài khoản còn tồn tại, "Tài khoản đã bị xóa" không có liên kết; URL ghi group=closed', async () => {
    const { user, router } = setup()
    await screen.findByRole('table')
    await user.click(screen.getByRole('tab', { name: 'Đã xử lý (12)' }))
    await waitFor(() => expect(dataRows()).toHaveLength(12))
    expect(router.state.location.search).toBe('?group=closed')
    expect(screen.getByText('12 report đã xử lý')).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader', { name: new RegExp(t('reports.user.cols.result')) }).length).toBeGreaterThan(0)
    expect(screen.getByText('Đã đình chỉ · 7 ngày')).toBeInTheDocument()
    expect(screen.getByText('Đã đình chỉ · 30 ngày')).toBeInTheDocument()
    expect(screen.getByText('Đã đình chỉ · Vĩnh viễn')).toBeInTheDocument()
    expect(screen.getAllByText('Đã bỏ qua').length).toBeGreaterThan(0)
    expect(screen.getByText('Tự đóng · tài khoản đã bị xóa')).toBeInTheDocument()
    const links = screen.getAllByRole('link', { name: t('reports.user.viewAccount') })
    expect(links).toHaveLength(11)
    expect(links[0]).toHaveAttribute('href', expect.stringMatching(/^\/learners\/[0-9a-f-]+$/))
    expect(within(rowWith('Tài khoản đã bị xóa')).queryByRole('link')).not.toBeInTheDocument()
    // Tài khoản đã xóa không có "Xem tài khoản" nên dòng đó giữ "Xem chi tiết" để mở drawer.
    expect(within(rowWith('Tài khoản đã bị xóa')).getByRole('button', { name: t('reports.user.viewDetail') })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: t('reports.user.viewDetail') })).toHaveLength(1)
  })

  it('lọc theo lý do và khoảng ngày nằm trên URL; Xóa bộ lọc trả lại đủ dòng', async () => {
    const { user, router } = setup()
    await screen.findByRole('table')
    await user.selectOptions(screen.getByLabelText(t('reports.user.reasonFilter')), 'spam')
    await waitFor(() => expect(router.state.location.search).toBe('?reason=spam'))
    await waitFor(() => expect(dataRows().length).toBeLessThan(14))
    for (const r of dataRows()) expect(r).toHaveTextContent(t('reports.reasons.spam'))
    expect(screen.getByRole('option', { name: t('reports.reasons.offensive_name') })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('state.noResults.clear') }))
    await waitFor(() => expect(dataRows()).toHaveLength(14))
    expect(router.state.location.search).toBe('')
  })

  it('khoảng ngày chỉ hôm nay còn 2 report; mở lại với URL có sẵn ?from&to cũng giữ', async () => {
    setup('/reports?from=2026-12-03&to=2026-12-03')
    await waitFor(() => expect(dataRows()).toHaveLength(2))
    expect(screen.getByLabelText(t('reports.user.sentFrom'))).toHaveValue('2026-12-03')
  })

  it('đổi lý do khi đang ở nhóm Đã xử lý giữ nhóm; đổi nhóm bỏ bộ lọc', async () => {
    const { user, router } = setup('/reports?group=closed&reason=spam')
    await screen.findByRole('table')
    expect(router.state.location.search).toBe('?group=closed&reason=spam')
    await user.click(screen.getByRole('tab', { name: /Chưa xử lý/ }))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(screen.getByLabelText(t('reports.user.reasonFilter'))).toHaveValue('')
  })

  it('hết report cần xử lý → trạng thái rỗng "Không còn report nào cần xử lý"', async () => {
    const mock = createMockReports({ now: () => NOW })
    const open = await mock.reports.listUser({ group: 'open', reason: null, from: null, to: null, sort: null, page: 1, pageSize: 100 })
    await mock.reports.ignoreMany(open.items.map((r) => r.reportId))
    setup('/reports', { mock })
    expect(await screen.findByText(t('reports.user.emptyOpen'))).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Chưa xử lý (0)' })).toBeInTheDocument()
  })

  it('lỗi tải: báo lỗi có Thử lại, không hiện dữ liệu cũ', async () => {
    const mock = createMockReports({ now: () => NOW })
    const spy = vi.spyOn(mock.reports, 'listUser').mockRejectedValueOnce(new Error('boom'))
    const { user } = setup('/reports', { mock })
    expect(await screen.findByRole('alert')).toHaveTextContent(t('state.error.title'))
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('common.retry') }))
    expect(await screen.findByRole('table')).toBeInTheDocument()
    expect(spy).toHaveBeenCalledTimes(2)
  })

  it('bấm dòng hoặc "Xem chi tiết" ghi ?report=id lên URL; đổi tab bỏ tham số của tab cũ', async () => {
    const { user, router } = setup('/reports?reason=spam')
    await screen.findByRole('table')
    await user.click(within(rowWith(name('seed:8'))).getByRole('button', { name: t('reports.user.viewDetail') }))
    expect(router.state.location.search).toBe(`?reason=spam&report=${userReportId(5)}`)
    // Drawer là hộp thoại modal: đóng bằng Escape trả URL về như cũ rồi mới đổi tab.
    await user.keyboard('{Escape}')
    await waitFor(() => expect(router.state.location.search).toBe('?reason=spam'))
    await user.click(screen.getByRole('tab', { name: t('reports.tabs.app') }))
    await waitFor(() => expect(router.state.location.search).toBe('?tab=app'))
  })
})
