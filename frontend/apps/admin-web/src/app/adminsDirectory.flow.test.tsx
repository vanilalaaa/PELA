import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSession } from '@/app/session/sessionStore'
import { AdminsPage } from '@/features/admins/presentation/AdminsPage'
import { createMockAdminDirectory } from '@/features/admins/infrastructure/mock/createMockAdminDirectory'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import { wireAdminDirectory } from './adminDirectoryWiring'

/** Danh bạ Admin đầu-cuối với server giả (app/ vì nối hạ tầng mock vào giao diện). Hôm nay = 20/12/2026. */
const NOW = Date.parse('2026-12-20T05:00:00Z')
const ME = 'ad000000-0000-4000-8000-000000000001'

async function setup(path = '/admins', scenario: string | null = null) {
  const mock = createMockAdminDirectory({ now: () => NOW, scenario })
  const uc = await wireAdminDirectory({ client: null, loadMock: async () => mock })
  const router = createMemoryRouter([{ path: '/admins', element: <AdminsPage /> }, { path: '/activity-log', element: <p>trang nhật ký</p> }], { initialEntries: [path] })
  render(
    <TestProviders admins={uc.admins}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { router, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}
const dataRows = () => screen.getAllByRole('row').slice(1)
const names = () => dataRows().map((r) => r.querySelector('td span.font-bold')?.textContent ?? '')

describe('Danh bạ Admin', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    useSession.setState({ status: 'signedIn', me: { adminId: ME, fullName: 'Trần Thu Hà', email: 'admin@pela.vn', avatarUrl: null } })
  })
  afterEach(() => {
    vi.useRealTimers()
    useSession.setState({ status: 'checking', me: null })
  })

  it('5 Admin theo ngày tham gia, đủ cột, chip "Bạn", vai trò Admin cố định, trạng thái Đang hoạt động, chân bảng', async () => {
    await setup()
    expect(await screen.findByRole('table', { name: t('admins.caption') })).toBeInTheDocument()
    for (const col of ['name', 'account', 'role', 'status', 'joined'] as const) expect(screen.getAllByRole('columnheader', { name: new RegExp(t(`admins.cols.${col}`)) })).toHaveLength(1)
    expect(dataRows()).toHaveLength(5)
    expect(names()).toEqual(['Trần Thu Hà', 'Nguyễn Văn Khoa', 'Lê Mai Phương', 'Phạm Đức Thịnh', 'Đỗ Thanh Tâm'])
    expect(within(dataRows()[0]!).getByText(t('admins.you'))).toBeInTheDocument()
    expect(within(dataRows()[1]!).queryByText(t('admins.you'))).not.toBeInTheDocument()
    // Tài khoản: username nếu có, không thì email.
    expect(within(dataRows()[0]!).getByText('admin.thuha')).toBeInTheDocument()
    expect(within(dataRows()[1]!).getByText('khoa@pela.vn')).toBeInTheDocument()
    for (const r of dataRows()) {
      expect(within(r).getByText(t('admins.role'))).toBeInTheDocument()
      expect(within(r).getByText('Đang hoạt động')).toBeInTheDocument()
    }
    expect(within(dataRows()[2]!).getByText('15/07/2026')).toBeInTheDocument()
    expect(screen.getByText(t('admins.footer', { count: 5 }))).toBeInTheDocument()
    expect(screen.queryByText('Active')).not.toBeInTheDocument()
  })

  it('chỉ xem: không chọn nhiều, không menu thao tác, không nút sửa/đình chỉ/xóa Admin khác (UC-17 E1)', async () => {
    await setup()
    await screen.findByRole('table')
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Thao tác cho/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /sửa|đình chỉ|xóa/i })).not.toBeInTheDocument()
  })

  it('tìm không phân biệt dấu; không có kết quả thì hiện Xóa bộ lọc', async () => {
    const { router, user } = await setup()
    await screen.findByRole('table')
    await user.type(screen.getByRole('searchbox', { name: t('admins.searchLabel') }), 'do thanh')
    await waitFor(() => expect(dataRows()).toHaveLength(1), { timeout: 3000 })
    expect(names()[0]).toContain('Đỗ Thanh Tâm')
    expect(new URLSearchParams(router.state.location.search).get('q')).toBe('do thanh')
    await user.clear(screen.getByRole('searchbox', { name: t('admins.searchLabel') }))
    await user.type(screen.getByRole('searchbox', { name: t('admins.searchLabel') }), 'khong co ai')
    expect(await screen.findByText(t('state.noResults.title'), undefined, { timeout: 3000 })).toBeInTheDocument()
  })

  it('sắp xếp theo họ tên (tăng rồi giảm) ở client', async () => {
    const { user } = await setup()
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: new RegExp(t('table.sortBy', { column: t('admins.cols.name') })) }))
    await waitFor(() => expect(names()[0]).toContain('Đỗ Thanh Tâm'))
    await user.click(screen.getByRole('button', { name: new RegExp(t('table.sortBy', { column: t('admins.cols.name') })) }))
    await waitFor(() => expect(names()[0]).toContain('Trần Thu Hà'))
  })

  it('bấm một dòng mở hồ sơ: thông tin, 3 thẻ, thao tác gần nhất, liên kết Nhật ký đã lọc theo Admin, dải "Chỉ xem"; Đóng bỏ ?admin=', async () => {
    const { router, user } = await setup()
    await screen.findByRole('table')
    await user.click(dataRows()[3]!)
    const dialog = await screen.findByRole('dialog', { name: t('admins.dialog.title') })
    expect(new URLSearchParams(router.state.location.search).get('admin')).toBe('ad000000-0000-4000-8000-000000000004')
    expect(await within(dialog).findByText('Phạm Đức Thịnh')).toBeInTheDocument()
    expect(within(dialog).getByText('admin.thinh')).toBeInTheDocument()
    expect(within(dialog).getByText(t('admins.dialog.role'))).toBeInTheDocument()
    expect(within(dialog).getByText('02/08/2026')).toBeInTheDocument()
    const count = within(dialog).getByText(t('admins.dialog.actions30d')).nextElementSibling!.textContent
    expect(Number(count)).toBeGreaterThanOrEqual(0)
    expect(within(dialog).getByText(t('admins.dialog.readonly'))).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /sửa|đình chỉ|xóa/i })).not.toBeInTheDocument()
    const link = within(dialog).getByRole('link', { name: new RegExp(t('admins.dialog.viewInLog')) })
    expect(link).toHaveAttribute('href', '/activity-log?adminId=ad000000-0000-4000-8000-000000000004')
    await user.click(within(dialog).getByRole('button', { name: t('admins.dialog.close') }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(new URLSearchParams(router.state.location.search).get('admin')).toBeNull()
  })

  it('"Xem trong Nhật ký" đi tới /activity-log?adminId=…', async () => {
    const { router, user } = await setup('/admins?admin=ad000000-0000-4000-8000-000000000002')
    const dialog = await screen.findByRole('dialog', { name: t('admins.dialog.title') })
    await user.click(await within(dialog).findByRole('link', { name: new RegExp(t('admins.dialog.viewInLog')) }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/activity-log'))
    expect(router.state.location.search).toBe('?adminId=ad000000-0000-4000-8000-000000000002')
  })

  it('Admin chưa có hoạt động: "Chưa có hoạt động trong 30 ngày."; id lạ: "Không tìm thấy Admin này."', async () => {
    await setup('/admins?admin=ad000000-0000-4000-8000-000000000002', 'noactivity')
    expect(await screen.findByText(t('admins.dialog.noRecent'))).toBeInTheDocument()
  })

  it('id không có trong danh bạ thì báo không tìm thấy', async () => {
    await setup('/admins?admin=ad000000-0000-4000-8000-0000000000ff')
    expect(await screen.findByText(t('admins.dialog.notFound'))).toBeInTheDocument()
  })

  it('lỗi tải hiện Thử lại; danh bạ rỗng hiện trạng thái rỗng', async () => {
    await setup('/admins', 'error')
    expect(await screen.findByText(t('state.error.title'))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('common.retry') })).toBeInTheDocument()
  })

  it('danh bạ rỗng', async () => {
    await setup('/admins', 'empty')
    expect(await screen.findByText(t('admins.empty.title'))).toBeInTheDocument()
  })
})
