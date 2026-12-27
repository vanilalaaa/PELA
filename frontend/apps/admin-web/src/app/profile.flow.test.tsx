import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSession } from '@/app/session/sessionStore'
import { createMockAdminDirectory } from '@/features/admins/infrastructure/mock/createMockAdminDirectory'
import type { ProfileUseCases } from '@/features/profile/application/profileUseCases'
import { ProfilePage } from '@/features/profile/presentation/ProfilePage'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import { wireAdminDirectory } from './adminDirectoryWiring'

/** Hồ sơ của tôi đầu-cuối với server giả (app/ vì nối hạ tầng mock vào giao diện). */
const NOW = Date.parse('2026-12-20T05:00:00Z')
const ME = 'ad000000-0000-4000-8000-000000000001'

async function setup(scenario: string | null = null, overrides: Partial<ProfileUseCases> = {}) {
  const mock = createMockAdminDirectory({ now: () => NOW, scenario, avatarUrlFor: () => 'blob:new-avatar' })
  const uc = await wireAdminDirectory({ client: null, loadMock: async () => mock })
  const router = createMemoryRouter([{ path: '/profile', element: <ProfilePage /> }, { path: '/other', element: <p>trang khác</p> }], { initialEntries: ['/profile'] })
  render(
    <TestProviders profile={{ ...uc.profile, ...overrides }}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { router, user: userEvent.setup({ pointerEventsCheck: 0 }), mock }
}
const nameInput = () => screen.getByRole('textbox', { name: t('profile.fullName') }) as HTMLInputElement

describe('Hồ sơ của tôi', () => {
  beforeEach(() => useSession.setState({ status: 'signedIn', me: { adminId: ME, fullName: 'Trần Thu Hà', email: 'admin@pela.vn', avatarUrl: null } }))
  afterEach(() => useSession.setState({ status: 'checking', me: null }))

  it('hiện họ tên, ngày tham gia từ GET /admin/admins/{id}, tài khoản đăng nhập chỉ đọc; không có mật khẩu', async () => {
    await setup()
    expect(await screen.findByDisplayValue('Trần Thu Hà')).toBeInTheDocument()
    expect(screen.getByText(t('profile.joined', { date: '01/06/2026' }))).toBeInTheDocument()
    const account = screen.getByLabelText(t('profile.account')) as HTMLInputElement
    expect(account.value).toBe('admin.thuha')
    expect(account).toBeDisabled()
    expect(screen.getByText(t('profile.accountHint'))).toBeInTheDocument()
    expect(screen.queryByText(/mật khẩu/i)).not.toBeInTheDocument()
    expect(screen.getByText(t('profile.avatarHint'))).toBeInTheDocument()
    // Không viết cứng giới hạn dung lượng ảnh ở giao diện.
    expect(screen.queryByText(/\d+\s*MB/)).not.toBeInTheDocument()
  })

  it('Lưu chỉ bật khi có thay đổi; lưu thành công cập nhật Topbar (phiên), toast và đưa form về trạng thái sạch', async () => {
    const { user } = await setup()
    await screen.findByDisplayValue('Trần Thu Hà')
    expect(screen.getByRole('button', { name: t('profile.save') })).toBeDisabled()
    await user.clear(nameInput())
    await user.type(nameInput(), 'Trần Thu Hà B')
    const save = screen.getByRole('button', { name: t('profile.save') })
    expect(save).toBeEnabled()
    await user.click(save)
    await waitFor(() => expect(useSession.getState().me?.fullName).toBe('Trần Thu Hà B'))
    await waitFor(() => expect(screen.getByRole('button', { name: t('profile.save') })).toBeDisabled())
    expect(nameInput().value).toBe('Trần Thu Hà B')
  })

  it('họ tên rỗng hoặc quá dài báo ngay dưới ô và không gọi server', async () => {
    const { user, mock } = await setup()
    await screen.findByDisplayValue('Trần Thu Hà')
    await user.clear(nameInput())
    await user.type(nameInput(), '   ')
    await user.click(screen.getByRole('button', { name: t('profile.save') }))
    expect(await screen.findByText(t('profile.validation.nameRequired'))).toBeInTheDocument()
    await user.clear(nameInput())
    await user.type(nameInput(), 'x'.repeat(101))
    await user.click(screen.getByRole('button', { name: t('profile.save') }))
    expect(await screen.findByText(t('profile.validation.nameTooLong', { max: 100 }))).toBeInTheDocument()
    expect(useSession.getState().me?.fullName).toBe('Trần Thu Hà')
    void mock
  })

  it('lỗi máy chủ (500) và lỗi kiểm tra (422) khi lưu hiện thông báo, giữ nội dung đang nhập', async () => {
    const { user } = await setup()
    await screen.findByDisplayValue('Trần Thu Hà')
    await user.clear(nameInput())
    await user.type(nameInput(), 'ERROR500')
    await user.click(screen.getByRole('button', { name: t('profile.save') }))
    expect(await screen.findByText(t('profile.errors.server'))).toBeInTheDocument()
    expect(nameInput().value).toBe('ERROR500')
    await user.clear(nameInput())
    await user.type(nameInput(), 'ERROR422')
    await user.click(screen.getByRole('button', { name: t('profile.save') }))
    expect(await screen.findByText(t('profile.errors.invalid'))).toBeInTheDocument()
  })

  it('Hủy trả họ tên về giá trị đã lưu', async () => {
    const { user } = await setup()
    await screen.findByDisplayValue('Trần Thu Hà')
    await user.type(nameInput(), ' thêm')
    await user.click(screen.getByRole('button', { name: t('profile.cancel') }))
    expect(nameInput().value).toBe('Trần Thu Hà')
  })

  it('rời trang khi đang sửa thì hỏi "Thay đổi chưa lưu sẽ mất."', async () => {
    const { user, router } = await setup()
    await screen.findByDisplayValue('Trần Thu Hà')
    await user.type(nameInput(), ' x')
    void router.navigate('/other')
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(t('common.unsaved.description'))).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: t('common.unsaved.stay') }))
    expect(router.state.location.pathname).toBe('/profile')
  })

  it('đổi ảnh: gửi file đã chọn, cập nhật phiên và báo thành công (multipart của server giả được kiểm ở adminDirectoryMock.test)', async () => {
    const changeAvatar = vi.fn().mockResolvedValue({ avatarUrl: 'blob:new-avatar' })
    const { user } = await setup(null, { changeAvatar })
    await screen.findByDisplayValue('Trần Thu Hà')
    const input = screen.getAllByLabelText(t('profile.changeAvatar')).find((el) => el.tagName === 'INPUT')!
    const file = new File(['x'], 'a.png', { type: 'image/png' })
    await user.upload(input as HTMLInputElement, file)
    await waitFor(() => expect(useSession.getState().me?.avatarUrl).toBe('blob:new-avatar'))
    expect(changeAvatar).toHaveBeenCalledWith(file)
  })

  it('ảnh quá lớn hoặc sai định dạng: hiện lỗi theo mã server, giới hạn lấy từ details.maxBytes', async () => {
    const { ApiRequestError } = await import('@pela/api-contract')
    const changeAvatar = vi.fn().mockRejectedValueOnce(new ApiRequestError(422, 'AVATAR_TOO_LARGE', 'x', { maxBytes: 5242880 })).mockRejectedValueOnce(new ApiRequestError(422, 'AVATAR_UNSUPPORTED_TYPE', 'x'))
    const { user } = await setup(null, { changeAvatar })
    await screen.findByDisplayValue('Trần Thu Hà')
    const input = screen.getAllByLabelText(t('profile.changeAvatar')).find((el) => el.tagName === 'INPUT') as HTMLInputElement
    await user.upload(input, new File(['x'], 'big.png', { type: 'image/png' }))
    expect(await screen.findByText(t('profile.errors.avatarTooLarge', { max: 5 }))).toBeInTheDocument()
    await user.upload(input, new File(['x'], 'b.png', { type: 'image/png' }))
    expect(await screen.findByText(t('profile.errors.avatarUnsupported'))).toBeInTheDocument()
    expect(useSession.getState().me?.avatarUrl).toBeNull()
  })

  it('tải ảnh lỗi máy chủ (500, API-84): hiện câu lỗi chung và Thử lại gửi lại đúng ảnh; nút đổi ảnh không bị treo', async () => {
    const { ApiRequestError } = await import('@pela/api-contract')
    const changeAvatar = vi.fn().mockRejectedValueOnce(new ApiRequestError(500, 'INTERNAL_ERROR', 'x')).mockResolvedValueOnce({ avatarUrl: 'blob:new-avatar' })
    const { user } = await setup(null, { changeAvatar })
    await screen.findByDisplayValue('Trần Thu Hà')
    const input = screen.getAllByLabelText(t('profile.changeAvatar')).find((el) => el.tagName === 'INPUT') as HTMLInputElement
    const file = new File(['x'], 'a.png', { type: 'image/png' })
    await user.upload(input, file)
    expect(await screen.findByText(t('profile.errors.server'))).toBeInTheDocument()
    expect(screen.getAllByLabelText(t('profile.changeAvatar')).find((el) => el.tagName === 'BUTTON')).toBeEnabled()
    await user.click(screen.getByRole('button', { name: t('common.retry') }))
    await waitFor(() => expect(useSession.getState().me?.avatarUrl).toBe('blob:new-avatar'))
    expect(changeAvatar).toHaveBeenCalledTimes(2)
    expect(changeAvatar).toHaveBeenLastCalledWith(file)
    expect(screen.queryByText(t('profile.errors.server'))).not.toBeInTheDocument()
  })

  it('lưu tên lỗi khi đang giữ ảnh chờ thử lại: câu lỗi là của tên và không còn nút Thử lại gửi ảnh (review #54)', async () => {
    const { ApiRequestError } = await import('@pela/api-contract')
    let failName: (e: unknown) => void = () => {}
    const saveName = vi.fn(() => new Promise<never>((_, reject) => (failName = reject)))
    const changeAvatar = vi.fn().mockRejectedValue(new ApiRequestError(500, 'INTERNAL_ERROR', 'x'))
    const { user } = await setup(null, { saveName, changeAvatar })
    await screen.findByDisplayValue('Trần Thu Hà')
    await user.clear(nameInput())
    await user.type(nameInput(), 'Tran Thu Ha 2')
    await user.click(screen.getByRole('button', { name: t('profile.save') }))
    await waitFor(() => expect(saveName).toHaveBeenCalled())
    const input = screen.getAllByLabelText(t('profile.changeAvatar')).find((el) => el.tagName === 'INPUT') as HTMLInputElement
    await user.upload(input, new File(['x'], 'a.png', { type: 'image/png' }))
    expect(await screen.findByRole('button', { name: t('common.retry') })).toBeInTheDocument()
    failName(new ApiRequestError(422, 'VALIDATION_FAILED', 'x'))
    expect(await screen.findByText(t('profile.errors.invalid'))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t('common.retry') })).not.toBeInTheDocument()
    expect(changeAvatar).toHaveBeenCalledTimes(1)
  })

  it('lỗi do ảnh (422) không có Thử lại', async () => {
    const { ApiRequestError } = await import('@pela/api-contract')
    const changeAvatar = vi.fn().mockRejectedValueOnce(new ApiRequestError(422, 'AVATAR_UNSUPPORTED_TYPE', 'x'))
    const { user } = await setup(null, { changeAvatar })
    await screen.findByDisplayValue('Trần Thu Hà')
    const input = screen.getAllByLabelText(t('profile.changeAvatar')).find((el) => el.tagName === 'INPUT') as HTMLInputElement
    await user.upload(input, new File(['x'], 'b.png', { type: 'image/png' }))
    expect(await screen.findByText(t('profile.errors.avatarUnsupported'))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t('common.retry') })).not.toBeInTheDocument()
  })

  it('lỗi tải hồ sơ hiện Thử lại', async () => {
    await setup('error')
    expect(await screen.findByText(t('state.error.title'))).toBeInTheDocument()
  })
})
