import data from '@pela/fixtures/mock/reports-admin.json'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createReportsUseCases } from '@/features/reports/application/reportsUseCases'
import type { AccountDirectory } from '@/features/reports/infrastructure/mock/accountDirectory'
import { createMockReports } from '@/features/reports/infrastructure/mock/createMockReports'
import { createFixtureDirectory, createMockStore, userReportId } from '@/features/reports/infrastructure/mock/mockReportsStore'
import { ReportsPage } from '@/features/reports/presentation/ReportsPage'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'

const { notify } = vi.hoisted(() => ({ notify: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/core/ui/notify', () => ({ notify }))

/** Drawer Report người dùng đầu-cuối với server giả: nội dung, đình chỉ, bỏ qua, 409. Hôm nay = 03/12/2026. */
const NOW = Date.parse('2026-12-03T05:00:00Z')
const name = (ref: string) => data.accounts.find((a) => a.ref === ref)!.fullName

function setup(path: string, directoryOf?: (base: AccountDirectory) => AccountDirectory, omitPending = false) {
  const store = createMockStore({ now: () => NOW })
  const base = createFixtureDirectory(store, () => NOW)
  const mock = createMockReports({ now: () => NOW, store, directory: directoryOf ? directoryOf(base) : base, omitPending })
  const router = createMemoryRouter([{ path: '/reports', element: <ReportsPage /> }, { path: '/learners/:userId', element: <p>trang tài khoản</p> }], { initialEntries: [path] })
  render(
    <TestProviders reports={createReportsUseCases(mock.reports, { bulkIgnore: false })}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, router, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}
const drawer = () => screen.findByRole('dialog', { name: t('reports.drawer.title') })

describe('Báo lỗi và Report: drawer report người dùng', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    notify.success.mockClear()
    notify.error.mockClear()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('mở theo ?report=: người bị report, số report đang mở, người report, lý do; có Bỏ qua và Đình chỉ', async () => {
    setup(`/reports?report=${userReportId(1)}`)
    const d = await drawer()
    expect(await within(d).findByText(name('sample:7'))).toBeInTheDocument()
    expect(within(d).getByText(/3 report đang mở về người này/)).toBeInTheDocument()
    expect(within(d).getByRole('button', { name: t('reports.drawer.ignore') })).toBeInTheDocument()
    expect(within(d).getByRole('button', { name: t('reports.drawer.suspend') })).toBeInTheDocument()
    expect(within(d).getByRole('link', { name: t('reports.user.viewAccount') })).toBeInTheDocument()
  })

  it('server chưa trả ngày hết hạn trong report (API-74): drawer lấy từ chi tiết tài khoản', async () => {
    setup(`/reports?report=${userReportId(5)}`, undefined, true)
    const d = await drawer()
    expect(await within(d).findByText('Đang bị đình chỉ đến 09/12/2026')).toBeInTheDocument()
  })

  it('server chưa trả ngày hết hạn (API-74): dòng bảng chỉ ghi "Đang bị đình chỉ"', async () => {
    setup('/reports', undefined, true)
    expect((await screen.findAllByText(t('reports.user.targetSuspended'))).length).toBeGreaterThan(0)
    expect(screen.queryByText(/^Đang bị đình chỉ đến/)).not.toBeInTheDocument()
  })

  it('người bị report đang bị đình chỉ: không có nút Đình chỉ, hiện trạng thái hiện tại, vẫn Bỏ qua', async () => {
    setup(`/reports?report=${userReportId(5)}`)
    const d = await drawer()
    expect(await within(d).findByText('Đang bị đình chỉ đến 09/12/2026')).toBeInTheDocument()
    expect(within(d).queryByRole('button', { name: t('reports.drawer.suspend') })).not.toBeInTheDocument()
    expect(within(d).getByRole('button', { name: t('reports.drawer.ignore') })).toBeInTheDocument()
    // Trạng thái hiện tại là chữ/huy hiệu: không phải nút, không focus được.
    expect(within(d).queryByRole('button', { name: /Đang bị đình chỉ/ })).not.toBeInTheDocument()
    const status = within(d).getByText('Đang bị đình chỉ đến 09/12/2026')
    expect(status.closest('button, a, [role="button"]')).toBeNull()
  })

  it('người bị report đang chờ xóa: chỉ Bỏ qua và Xem tài khoản', async () => {
    setup(`/reports?report=${userReportId(6)}`)
    const d = await drawer()
    const status = await within(d).findByText('Tài khoản đang chờ xóa')
    expect(within(d).queryByRole('button', { name: /Tài khoản đang chờ xóa/ })).not.toBeInTheDocument()
    expect(status.closest('button, a, [role="button"]')).toBeNull()
    expect(within(d).queryByRole('button', { name: t('reports.drawer.suspend') })).not.toBeInTheDocument()
    expect(within(d).getByRole('link', { name: t('reports.user.viewAccount') })).toBeInTheDocument()
  })

  it('report đã đóng (người bị report đã xóa): không có hành động, không có Xem tài khoản', async () => {
    setup(`/reports?group=closed&report=${userReportId(21)}`)
    const d = await drawer()
    expect(await within(d).findByText(t('reports.user.targetDeleted'))).toBeInTheDocument()
    expect(within(d).queryByRole('button', { name: t('reports.drawer.ignore') })).not.toBeInTheDocument()
    expect(within(d).queryByRole('link', { name: t('reports.user.viewAccount') })).not.toBeInTheDocument()
  })

  it('đình chỉ từ drawer: lý do điền sẵn, nêu số report sẽ đóng; xong đóng drawer, toast, báo cáo cùng người bị đóng theo', async () => {
    const { user, router } = setup(`/reports?report=${userReportId(1)}`)
    const d = await drawer()
    await user.click(await within(d).findByRole('button', { name: t('reports.drawer.suspend') }))
    const dialog = await screen.findByRole('dialog', { name: t('suspend.title') })
    expect(within(dialog).getByText('Đóng 3 report đang mở về người này.')).toBeInTheDocument()
    expect((within(dialog).getByLabelText(t('suspend.reason')) as HTMLTextAreaElement).value).toContain('Vi phạm quy định cộng đồng')
    await user.click(within(dialog).getByRole('button', { name: t('suspend.confirm') }))
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(`Đã đình chỉ ${name('sample:7')}. Đã đóng 3 report.`))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    await waitFor(() => expect(screen.getAllByRole('row').slice(1)).toHaveLength(11))
  })

  it('đình chỉ: để trống lý do thì báo lỗi ngay trong hộp, không gọi server', async () => {
    const { user, mock } = setup(`/reports?report=${userReportId(1)}`)
    const ban = vi.spyOn(mock.reports, 'ban')
    const d = await drawer()
    await user.click(await within(d).findByRole('button', { name: t('reports.drawer.suspend') }))
    const dialog = await screen.findByRole('dialog', { name: t('suspend.title') })
    await user.clear(within(dialog).getByLabelText(t('suspend.reason')))
    await user.click(within(dialog).getByRole('button', { name: t('suspend.confirm') }))
    expect(await within(dialog).findByText(t('suspend.errors.reason.required'))).toBeInTheDocument()
    expect(ban).not.toHaveBeenCalled()
  })

  it('409 vì Admin khác vừa đình chỉ: đóng hộp, toast giải thích, drawer tải lại và hết nút Đình chỉ', async () => {
    const { user } = setup(`/reports?report=${userReportId(1)}`, (base) => {
      let taken = false
      return {
        lookup: async (id) => {
          const e = await base.lookup(id)
          return e && taken && e.userId === (await base.lookup(id))?.userId && e.fullName === name('sample:7') ? { ...e, status: 'suspended', suspendedUntil: null } : e
        },
        suspend: async () => {
          taken = true
          return 'already_suspended'
        },
      }
    })
    const d = await drawer()
    await user.click(await within(d).findByRole('button', { name: t('reports.drawer.suspend') }))
    const dialog = await screen.findByRole('dialog', { name: t('suspend.title') })
    await user.click(within(dialog).getByRole('button', { name: t('suspend.confirm') }))
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith(t('reports.errors.targetAlreadySuspended')))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: t('suspend.title') })).not.toBeInTheDocument())
    await waitFor(() => expect(within(screen.getByRole('dialog', { name: t('reports.drawer.title') })).queryByRole('button', { name: t('reports.drawer.suspend') })).not.toBeInTheDocument())
    expect(within(screen.getByRole('dialog', { name: t('reports.drawer.title') })).getByText('Đang bị đình chỉ vĩnh viễn')).toBeInTheDocument()
  })

  it('bỏ qua từ drawer: hộp xác nhận, xong đóng drawer, toast, báo cáo biến khỏi nhóm Chưa xử lý', async () => {
    const { user, router } = setup(`/reports?report=${userReportId(1)}`)
    const d = await drawer()
    await user.click(await within(d).findByRole('button', { name: t('reports.drawer.ignore') }))
    const dialog = await screen.findByRole('dialog', { name: t('reports.ignore.title') })
    await user.click(within(dialog).getByRole('button', { name: t('reports.ignore.confirm') }))
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(t('reports.ignore.done')))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    await waitFor(() => expect(screen.getAllByRole('row').slice(1)).toHaveLength(13))
  })

  it('menu dòng: có Xem chi tiết, Bỏ qua, Đình chỉ cho người đang hoạt động; người đang bị đình chỉ không có Đình chỉ', async () => {
    const { user } = setup('/reports')
    await screen.findByRole('table')
    const row = (n: string) => screen.getAllByRole('row').find((r) => r.textContent?.includes(n))!
    await user.click(within(row(name('sample:7'))).getByRole('button', { name: /thao tác|Thao tác/ }))
    expect(screen.getByRole('menuitem', { name: t('reports.drawer.suspend') })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: t('reports.drawer.ignore') })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.click(within(row(name('seed:8'))).getByRole('button', { name: /thao tác|Thao tác/ }))
    expect(screen.queryByRole('menuitem', { name: t('reports.drawer.suspend') })).not.toBeInTheDocument()
  })

  describe('lịch sử report của người bị report (GAP-127)', () => {
    it('hiện tổng số report đã nhận, các report về người này, report đang xem không có nút; "Xem chi tiết" mở report đó trong drawer, ghi chú trong ngoặc kép', async () => {
      const { router, user } = setup(`/reports?report=${userReportId(1)}`)
      const d = await drawer()
      const history = await within(d).findByRole('region', { name: t('reports.drawer.history', { count: 3 }) })
      expect(within(d).getByText(new RegExp(t('reports.drawer.received', { count: 3 })))).toBeInTheDocument()
      expect(within(history).getAllByRole('listitem')).toHaveLength(3)
      expect(within(history).getByText(t('reports.drawer.historyCurrent'))).toBeInTheDocument()
      const buttons = within(history).getAllByRole('button', { name: /Xem chi tiết report ngày/ })
      expect(buttons).toHaveLength(2)
      expect(within(history).queryByRole('button', { name: /Xem thêm/ })).not.toBeInTheDocument()
      await user.click(buttons[buttons.length - 1]!)
      await waitFor(() => expect(router.state.location.search).not.toContain(userReportId(1)))
      const note = data.userReports.find((r, i) => i < 3 && r.note)!.note!
      expect(await within(await drawer()).findByText(t('reports.drawer.quoted', { note }))).toBeInTheDocument()
    })

    it('nhiều report: hiện 3 dòng kèm "Xem thêm n report"; mở hết 10 dòng server trả và chỉ sang trang tài khoản để xem tất cả', async () => {
      const store = createMockStore({ now: () => NOW })
      const first = store.data.userReports.find((r) => r.reportId === userReportId(1))!
      for (let i = 0; i < 9; i++) store.data.userReports.push({ ...first, reportId: `0e7e0000-0000-4000-8000-9${String(i).padStart(11, '0')}`, status: 'dismissed', createdAt: `2026-10-${String(10 + i).padStart(2, '0')}T08:00:00+07:00` })
      const mock = createMockReports({ now: () => NOW, store, directory: createFixtureDirectory(store, () => NOW) })
      const router = createMemoryRouter([{ path: '/reports', element: <ReportsPage /> }, { path: '/learners/:userId', element: <p>trang tài khoản</p> }], { initialEntries: [`/reports?report=${userReportId(1)}`] })
      render(
        <TestProviders reports={createReportsUseCases(mock.reports, { bulkIgnore: false })}>
          <RouterProvider router={router} />
        </TestProviders>,
      )
      const user = userEvent.setup({ pointerEventsCheck: 0 })
      const d = await drawer()
      const history = await within(d).findByRole('region', { name: t('reports.drawer.history', { count: 12 }) })
      expect(within(history).getAllByRole('listitem')).toHaveLength(3)
      await user.click(within(history).getByRole('button', { name: t('reports.drawer.historyMore', { count: 7 }) }))
      expect(within(history).getAllByRole('listitem')).toHaveLength(10)
      await user.click(within(history).getByRole('link', { name: t('reports.drawer.historyAll', { count: 12 }) }))
      expect(router.state.location.pathname).toBe(`/learners/${first.targetId}`)
    })
  })
})
