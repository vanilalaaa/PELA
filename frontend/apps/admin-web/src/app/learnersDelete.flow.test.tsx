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

/** Xóa tài khoản (BR-33) đầu-cuối với server giả. Hôm nay = 03/12/2026; xóa vĩnh viễn sau 30 ngày = 02/01/2027. */
const NOW = Date.parse('2026-12-03T05:00:00Z')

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
  return { mock, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}
const rowOf = (name: string) => screen.getByText(name).closest('tr')!
const emailBox = (email: string) => screen.getByLabelText(`Nhập email ${email} để xác nhận`)
const deleteButton = () => within(screen.getByRole('dialog')).getByRole('button', { name: t('learners.delete.confirm') })

async function openFromRow(user: ReturnType<typeof userEvent.setup>, name: string) {
  await screen.findByRole('table')
  await user.click(within(rowOf(name)).getByRole('button', { name: t('table.rowActions', { name }) }))
  await user.click(screen.getByRole('menuitem', { name: t('learners.actions.delete') }))
}

describe('Xóa tài khoản người học', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    notify.success.mockClear()
  })
  afterEach(() => vi.useRealTimers())

  it('hộp nêu hệ quả BR-33 với số ngày từ server, ô nhập email; nút Xóa khóa tới khi nhập đúng email', async () => {
    const { user } = setup('/learners?pageSize=50')
    await openFromRow(user, 'Hoa Demo')
    const dialog = screen.getByRole('dialog', { name: t('learners.delete.title') })
    expect(dialog).toHaveAccessibleDescription('Hoa Demo sẽ bị đăng xuất khỏi mọi thiết bị và ẩn khỏi người học khác ngay. Tài khoản bị xóa vĩnh viễn trong 30 ngày và không thể hoàn tác.')
    expect(deleteButton()).toBeDisabled()
    await user.type(emailBox('learner7@pela.local'), 'learner7@pela.loca')
    expect(deleteButton()).toBeDisabled()
    await user.type(emailBox('learner7@pela.local'), 'l')
    expect(deleteButton()).toBeEnabled()
    await user.clear(emailBox('learner7@pela.local'))
    await user.type(emailBox('learner7@pela.local'), '  LEARNER7@pela.local ')
    expect(deleteButton()).toBeEnabled()
    await user.type(emailBox('learner7@pela.local'), 'x')
    expect(deleteButton()).toBeDisabled()
  })

  it('số ngày chờ xóa lấy từ server, không hard-code', async () => {
    const mock = createMockLearners()
    const list = mock.learners.list.bind(mock.learners)
    vi.spyOn(mock.learners, 'list').mockImplementation(async (q) => ({ ...(await list(q)), deletionGraceDays: 45 }))
    const { user } = setup('/learners?pageSize=50', mock)
    await openFromRow(user, 'Hoa Demo')
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(/trong 45 ngày/)
  })

  it('server chưa trả số ngày (API-73): hộp Xóa nói chung chung, không có số ngày', async () => {
    const mock = createMockLearners()
    const list = mock.learners.list.bind(mock.learners)
    vi.spyOn(mock.learners, 'list').mockImplementation(async (q) => ({ ...(await list(q)), deletionGraceDays: null }))
    const { user } = setup('/learners?pageSize=50', mock)
    await openFromRow(user, 'Hoa Demo')
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(t('learners.delete.bodyNoDays'))
  })

  it('xóa: gọi server đúng tài khoản, toast kèm ngày xóa vĩnh viễn, dòng thành Chờ xóa và hết menu thao tác', async () => {
    const mock = createMockLearners()
    const remove = vi.spyOn(mock.learners, 'remove')
    const { user } = setup('/learners?pageSize=50', mock)
    await openFromRow(user, 'Hoa Demo')
    await user.type(emailBox('learner7@pela.local'), 'learner7@pela.local')
    await user.click(deleteButton())
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(remove).toHaveBeenCalledWith(seedId(7))
    expect(notify.success).toHaveBeenCalledWith('Đã xóa Hoa Demo. Tài khoản sẽ bị xóa vĩnh viễn ngày 02/01/2027.')
    await waitFor(() => expect(within(rowOf('Hoa Demo')).getByText('Chờ xóa')).toBeInTheDocument())
    expect(within(rowOf('Hoa Demo')).getByText('Xóa vĩnh viễn ngày 02/01/2027')).toBeInTheDocument()
    expect(within(rowOf('Hoa Demo')).queryByRole('button', { name: /^Thao tác cho/ })).not.toBeInTheDocument()
  })

  it('xóa được cả tài khoản đang bị đình chỉ; Hủy không gọi server', async () => {
    const mock = createMockLearners()
    const remove = vi.spyOn(mock.learners, 'remove')
    const { user } = setup('/learners?pageSize=50', mock)
    await openFromRow(user, 'Khoa Demo')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('common.cancel') }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(remove).not.toHaveBeenCalled()
    await openFromRow(user, 'Khoa Demo')
    await user.type(emailBox('learner8@pela.local'), 'learner8@pela.local')
    await user.click(deleteButton())
    await waitFor(() => expect(within(rowOf('Khoa Demo')).getByText('Chờ xóa')).toBeInTheDocument())
  })

  it('lỗi từ server (đã chờ xóa): hộp vẫn mở và báo lỗi; không có xóa hàng loạt', async () => {
    const mock = createMockLearners()
    vi.spyOn(mock.learners, 'remove').mockRejectedValueOnce(new ApiRequestError(409, 'ACCOUNT_PENDING_DELETION', 'x'))
    const { user } = setup('/learners?pageSize=50', mock)
    await openFromRow(user, 'Hoa Demo')
    await user.type(emailBox('learner7@pela.local'), 'learner7@pela.local')
    await user.click(deleteButton())
    expect(await screen.findByRole('alert')).toHaveTextContent(t('learners.errors.alreadyPendingDeletion'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('common.cancel') }))
    await user.click(screen.getByRole('checkbox', { name: t('table.selectRow', { name: 'Hoa Demo' }) }))
    expect(within(screen.getByRole('region', { name: t('table.bulkBar') })).queryByRole('button', { name: /xóa/i })).not.toBeInTheDocument()
  })

  it('trang chi tiết: Xóa tài khoản rồi chuyển sang Chờ xóa, chỉ xem', async () => {
    const { user } = setup(`/learners/${seedId(3)}`)
    await screen.findByRole('heading', { name: 'Chi Demo' })
    await user.click(screen.getByRole('button', { name: t('learners.actions.delete') }))
    await user.type(emailBox('learner3@pela.local'), 'learner3@pela.local')
    await user.click(deleteButton())
    const profile = await screen.findByRole('region', { name: t('learners.detail.profile') })
    await waitFor(() => expect(within(profile).getByText(t('learners.detail.pendingDeletion'))).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: t('learners.actions.delete') })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t('learners.actions.suspend') })).not.toBeInTheDocument()
  })
})
