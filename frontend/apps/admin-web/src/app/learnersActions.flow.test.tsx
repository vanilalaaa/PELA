import { ApiRequestError } from '@pela/api-contract'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLearnersUseCases } from '@/features/learners/application/learnersUseCases'
import { createMockLearners } from '@/features/learners/infrastructure/mock/createMockLearners'
import { seedId } from '@/features/learners/infrastructure/mock/mockLearnersStore'
import { LearnerDetailPage } from '@/features/learners/presentation/LearnerDetailPage'
import { LearnersPage } from '@/features/learners/presentation/LearnersPage'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'

const { notify } = vi.hoisted(() => ({ notify: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/core/ui/notify', () => ({ notify }))

/** Đình chỉ, gỡ đình chỉ (từng tài khoản và hàng loạt) đầu-cuối với server giả. Hôm nay = 03/12/2026. */
const NOW = Date.parse('2026-12-03T05:00:00Z')
const base = { q: '', status: null, cefrLevel: null, from: null, to: null, sort: null, page: 1, pageSize: 100 } as const

function setup(path: string, mock = createMockLearners()) {
  const router = createMemoryRouter(
    [
      { path: '/learners', element: <LearnersPage /> },
      { path: '/learners/:userId', element: <LearnerDetailPage /> },
    ],
    { initialEntries: [path] },
  )
  render(
    <TestProviders learners={createLearnersUseCases(mock.learners)}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, router, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}
const rowOf = (name: string) => screen.getByText(name).closest('tr')!
const pick = (user: ReturnType<typeof userEvent.setup>, ...names: string[]) => Promise.all(names.map((n) => user.click(screen.getByRole('checkbox', { name: t('table.selectRow', { name: n }) })))).then(() => undefined)
const reasonBox = () => screen.getByLabelText(t('suspend.reason'))
const bulkBar = () => screen.getByRole('region', { name: t('table.bulkBar') })

async function pickAndOpen(user: ReturnType<typeof userEvent.setup>, names: string[], action: 'suspend' | 'unsuspend') {
  await screen.findByRole('table')
  for (const n of names) await user.click(screen.getByRole('checkbox', { name: t('table.selectRow', { name: n }) }))
  await user.click(within(bulkBar()).getByRole('button', { name: t(`learners.actions.${action}`) }))
}

// Bảng 50 dòng + nhiều lần bấm: chậm khi cả bộ test chạy song song.
vi.setConfig({ testTimeout: 20_000 })

describe('Đình chỉ và gỡ đình chỉ tài khoản', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    notify.success.mockClear()
    notify.error.mockClear()
  })
  afterEach(() => vi.useRealTimers())

  it('menu dòng: đang hoạt động có Đình chỉ, đang bị đình chỉ có Gỡ đình chỉ, không có Xóa ở đợt này', async () => {
    const { user } = setup('/learners?pageSize=50')
    await screen.findByRole('table')
    await user.click(within(rowOf('Hoa Demo')).getByRole('button', { name: t('table.rowActions', { name: 'Hoa Demo' }) }))
    expect(screen.getByRole('menuitem', { name: t('learners.actions.suspend') })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: t('learners.actions.unsuspend') })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.click(within(rowOf('Khoa Demo')).getByRole('button', { name: t('table.rowActions', { name: 'Khoa Demo' }) }))
    expect(screen.getByRole('menuitem', { name: t('learners.actions.unsuspend') })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: t('learners.actions.suspend') })).not.toBeInTheDocument()
  })

  it('đình chỉ một tài khoản 7 ngày: gửi đúng thời hạn và lý do, báo toast, bảng cập nhật trạng thái và hạn', async () => {
    const mock = createMockLearners()
    const suspend = vi.spyOn(mock.learners, 'suspend')
    const { user } = setup('/learners?pageSize=50', mock)
    await screen.findByRole('table')
    await user.click(within(rowOf('Hoa Demo')).getByRole('button', { name: t('table.rowActions', { name: 'Hoa Demo' }) }))
    await user.click(screen.getByRole('menuitem', { name: t('learners.actions.suspend') }))
    const dialog = screen.getByRole('dialog', { name: t('suspend.title') })
    await user.type(reasonBox(), 'Spam bảng xếp hạng')
    await user.click(within(dialog).getByRole('button', { name: t('suspend.confirm') }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(suspend).toHaveBeenCalledWith([seedId(7)], { days: 7, reason: 'Spam bảng xếp hạng' })
    expect(notify.success).toHaveBeenCalledWith('Đã đình chỉ 1 tài khoản.')
    await waitFor(() => expect(within(rowOf('Hoa Demo')).getByText('Đang bị đình chỉ')).toBeInTheDocument())
    expect(within(rowOf('Hoa Demo')).getByText('Đến 10/12/2026')).toBeInTheDocument()
  })

  it('không nhập lý do thì báo lỗi dưới ô và không gọi server', async () => {
    const mock = createMockLearners()
    const suspend = vi.spyOn(mock.learners, 'suspend')
    const { user } = setup('/learners?pageSize=50', mock)
    await screen.findByRole('table')
    await user.click(within(rowOf('Hoa Demo')).getByRole('button', { name: t('table.rowActions', { name: 'Hoa Demo' }) }))
    await user.click(screen.getByRole('menuitem', { name: t('learners.actions.suspend') }))
    await user.click(screen.getByRole('button', { name: t('suspend.confirm') }))
    expect(screen.getByText(t('suspend.errors.reason.required'))).toBeInTheDocument()
    expect(suspend).not.toHaveBeenCalled()
  })

  it('nút hàng loạt chỉ bật khi có dòng hợp lệ: chỉ đang hoạt động → chỉ Đình chỉ; chỉ đang bị đình chỉ → chỉ Gỡ; chỉ Chờ xóa → cả hai tắt', async () => {
    const mock = createMockLearners()
    const pending = (await mock.learners.list({ ...base, status: 'pending_deletion' })).items[0]!.fullName
    const { user } = setup('/learners?pageSize=50', mock)
    await screen.findByRole('table')
    const state = () => [within(bulkBar()).getByRole('button', { name: t('learners.actions.suspend') }), within(bulkBar()).getByRole('button', { name: t('learners.actions.unsuspend') })].map((b) => (b as HTMLButtonElement).disabled)

    await pick(user, 'Hoa Demo')
    expect(state()).toEqual([false, true])
    await pick(user, 'Hoa Demo', 'Khoa Demo')
    expect(state()).toEqual([true, false])
    await user.click(within(bulkBar()).getByRole('button', { name: t('table.clearSelection') }))
    await pick(user, pending)
    expect(state()).toEqual([true, true])
    await pick(user, 'Hoa Demo')
    expect(state()).toEqual([false, true])
    expect(within(bulkBar()).queryByRole('button', { name: /xóa/i })).not.toBeInTheDocument()
  })

  it('đình chỉ hàng loạt: bỏ qua dòng đang bị đình chỉ và Chờ xóa, chỉ gửi dòng hợp lệ, toast đủ số, bỏ chọn', async () => {
    const mock = createMockLearners()
    const pending = (await mock.learners.list({ ...base, status: 'pending_deletion' })).items[0]!
    const suspend = vi.spyOn(mock.learners, 'suspend')
    const { user } = setup('/learners?pageSize=50', mock)
    await pickAndOpen(user, ['Minh Anh Demo', 'Bao Demo', 'Khoa Demo', pending.fullName], 'suspend')
    const dialog = screen.getByRole('dialog', { name: 'Đình chỉ 2 tài khoản?' })
    expect(within(dialog).getByText('Bỏ qua 2 tài khoản đang bị đình chỉ hoặc chờ xóa.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('radio', { name: t('suspend.options.permanent') }))
    await user.type(reasonBox(), 'Vi phạm nặng')
    await user.click(within(dialog).getByRole('button', { name: t('suspend.confirm') }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    // Thứ tự theo bảng: Bao đăng ký sau Minh Anh nên đứng trước.
    expect(suspend).toHaveBeenCalledWith([seedId(2), seedId(1)], { days: null, reason: 'Vi phạm nặng' })
    expect(notify.success).toHaveBeenCalledWith('Đã đình chỉ 2 tài khoản. Bỏ qua 2 tài khoản đang bị đình chỉ hoặc chờ xóa.')
    // Đình chỉ vĩnh viễn của dòng bị bỏ qua không bị rút ngắn.
    const khoa = await mock.learners.get(seedId(8))
    expect(khoa.suspendedUntil).not.toBeNull()
    await waitFor(() => expect(screen.queryByText(t('table.selected', { count: 2 }))).not.toBeInTheDocument())
    expect(within(rowOf('Minh Anh Demo')).getByText('Vĩnh viễn')).toBeInTheDocument()
  })

  it('gỡ đình chỉ có xác nhận; hàng loạt bỏ qua dòng không bị đình chỉ và chỉ gửi dòng hợp lệ', async () => {
    const mock = createMockLearners()
    const unsuspend = vi.spyOn(mock.learners, 'unsuspend')
    const { user } = setup('/learners?pageSize=50', mock)
    await pickAndOpen(user, ['Khoa Demo', 'Minh Anh Demo'], 'unsuspend')
    const dialog = screen.getByRole('dialog', { name: t('learners.unsuspend.title') })
    expect(dialog).toHaveTextContent('Khoa Demo sẽ đăng nhập lại được')
    expect(dialog).toHaveTextContent('Bỏ qua 1 tài khoản không bị đình chỉ.')
    expect(unsuspend).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: t('learners.unsuspend.confirm') }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(unsuspend).toHaveBeenCalledWith([seedId(8)])
    expect(notify.success).toHaveBeenCalledWith('Đã gỡ đình chỉ 1 tài khoản. Bỏ qua 1 tài khoản không bị đình chỉ.')
    await waitFor(() => expect(within(rowOf('Khoa Demo')).getByText('Đang hoạt động')).toBeInTheDocument())
  })

  it('lỗi từ server: hộp vẫn mở với thông báo lỗi và lựa chọn được giữ để thử lại', async () => {
    const mock = createMockLearners()
    const suspend = vi.spyOn(mock.learners, 'suspend').mockRejectedValueOnce(new ApiRequestError(500, 'BOOM', 'BOOM'))
    const { user } = setup('/learners?pageSize=50', mock)
    await pickAndOpen(user, ['Minh Anh Demo', 'Bao Demo'], 'suspend')
    await user.type(reasonBox(), 'x')
    await user.click(screen.getByRole('button', { name: t('suspend.confirm') }))
    expect(await screen.findByRole('alert')).toHaveTextContent(t('learners.errors.server'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('suspend.confirm') }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(suspend).toHaveBeenCalledTimes(2)
    expect(notify.success).toHaveBeenCalledWith('Đã đình chỉ 2 tài khoản.')
  })

  it('trang chi tiết: Đình chỉ rồi Gỡ đình chỉ; trạng thái đổi theo server; Chờ xóa không có nút', async () => {
    const mock = createMockLearners()
    const { user } = setup(`/learners/${seedId(2)}`, mock)
    await screen.findByRole('heading', { name: 'Bao Demo' })
    expect(screen.queryByRole('button', { name: t('learners.actions.unsuspend') })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('learners.actions.suspend') }))
    await user.click(screen.getByRole('radio', { name: t('suspend.options.30') }))
    await user.type(reasonBox(), 'Quấy rối')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('suspend.confirm') }))
    const profile = await screen.findByRole('region', { name: t('learners.detail.profile') })
    await waitFor(() => expect(within(profile).getByText('Đang bị đình chỉ')).toBeInTheDocument())
    expect(within(profile).getByText('Đến 02/01/2027')).toBeInTheDocument()
    expect(within(profile).getByText('Quấy rối')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t('learners.actions.suspend') })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: t('learners.actions.unsuspend') }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('learners.unsuspend.confirm') }))
    await waitFor(() => expect(within(profile).getByText('Đang hoạt động')).toBeInTheDocument())
    expect(notify.success).toHaveBeenLastCalledWith('Đã gỡ đình chỉ 1 tài khoản.')
  })
})
