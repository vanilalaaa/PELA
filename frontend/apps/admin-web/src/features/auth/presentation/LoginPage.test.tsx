import { ApiRequestError } from '@pela/api-contract'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSession } from '@/app/session/sessionStore'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import type { AdminMe } from '../application/types'
import { NotAdminError } from '../application/types'
import { LoginPage } from './LoginPage'

const ME: AdminMe = { userId: 'u1', fullName: 'Trần Thu Hà', email: 'admin@pela.vn', avatarUrl: null, role: 'admin', status: 'active' }

function setup(login: (e: string, p: string) => Promise<AdminMe>, opts: { delay?: number } = {}) {
  const router = createMemoryRouter(
    [
      { path: '/login', element: <LoginPage /> },
      { path: '/403', element: <p>forbidden</p> },
    ],
    { initialEntries: ['/login'] },
  )
  const user = userEvent.setup({ delay: opts.delay ?? null, advanceTimers: opts.delay === undefined ? undefined : vi.advanceTimersByTime })
  render(
    <TestProviders auth={{ login }}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { router, user }
}

const email = () => screen.getByLabelText(t('login.email')) as HTMLInputElement
const password = () => screen.getByLabelText(t('login.password')) as HTMLInputElement
const submit = () => screen.getByRole('button', { name: t('login.submit') })

async function fill(user: ReturnType<typeof userEvent.setup>, e = 'admin@pela.vn', p = 'secret') {
  await user.type(email(), e)
  await user.type(password(), p)
}

describe('LoginPage', () => {
  beforeEach(() => useSession.setState({ status: 'signedOut', me: null, notice: null }))
  afterEach(() => vi.useRealTimers())

  it('có thuộc tính autocomplete và không có đăng ký, quên mật khẩu, ghi nhớ', () => {
    setup(vi.fn())
    expect(email()).toHaveAttribute('autocomplete', 'username')
    expect(password()).toHaveAttribute('autocomplete', 'current-password')
    expect(screen.getByText(t('login.support'))).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('gửi form trống: báo lỗi dưới từng ô và focus ô lỗi đầu tiên, không gọi API', async () => {
    const login = vi.fn()
    const { user } = setup(login)
    await user.click(submit())
    expect(await screen.findByText(t('login.validation.emailRequired'))).toBeInTheDocument()
    expect(screen.getByText(t('login.validation.passwordRequired'))).toBeInTheDocument()
    expect(email()).toHaveFocus()
    expect(email()).toHaveAttribute('aria-invalid', 'true')
    expect(login).not.toHaveBeenCalled()
  })

  it('email sai định dạng báo lỗi khi rời ô (blur)', async () => {
    const { user } = setup(vi.fn())
    await user.type(email(), 'abc')
    await user.tab()
    expect(await screen.findByText(t('login.validation.emailInvalid'))).toBeInTheDocument()
  })

  it('Enter gửi form; thành công → signIn', async () => {
    const login = vi.fn().mockResolvedValue(ME)
    const { user } = setup(login)
    await fill(user)
    await user.keyboard('{Enter}')
    await waitFor(() => expect(useSession.getState().status).toBe('signedIn'))
    expect(login).toHaveBeenCalledWith('admin@pela.vn', 'secret')
    expect(useSession.getState().me?.fullName).toBe('Trần Thu Hà')
  })

  it('chặn gửi hai lần khi đang đăng nhập', async () => {
    let resolve!: (me: AdminMe) => void
    const login = vi.fn(() => new Promise<AdminMe>((r) => (resolve = r)))
    const { user } = setup(login)
    await fill(user)
    await user.click(submit())
    await user.click(screen.getByRole('button', { name: t('login.submitting') }))
    expect(login).toHaveBeenCalledTimes(1)
    resolve(ME)
    await waitFor(() => expect(useSession.getState().status).toBe('signedIn'))
  })

  it('sai email hoặc mật khẩu: banner, giữ email, xóa mật khẩu, focus mật khẩu', async () => {
    const { user } = setup(vi.fn().mockRejectedValue(new ApiRequestError(401, 'INVALID_CREDENTIALS', 'x')))
    await fill(user)
    await user.click(submit())
    expect(await screen.findByRole('alert')).toHaveTextContent(t('login.errors.invalidCredentials'))
    expect(email().value).toBe('admin@pela.vn')
    expect(password().value).toBe('')
    expect(password()).toHaveFocus()
  })

  it('mất mạng hoặc lỗi máy chủ: giữ cả hai ô', async () => {
    const { user } = setup(vi.fn().mockRejectedValue(new ApiRequestError(0, 'NETWORK', 'x')))
    await fill(user)
    await user.click(submit())
    expect(await screen.findByText(t('login.errors.network'))).toBeInTheDocument()
    expect(email().value).toBe('admin@pela.vn')
    expect(password().value).toBe('secret')
  })

  it('không hoạt động và quá nhiều yêu cầu', async () => {
    const { user } = setup(vi.fn().mockRejectedValueOnce(new ApiRequestError(403, 'ACCOUNT_SUSPENDED', 'x')).mockRejectedValueOnce(new ApiRequestError(429, 'RATE', 'x', undefined, 30)))
    await fill(user)
    await user.click(submit())
    expect(await screen.findByText(t('login.errors.inactive'))).toBeInTheDocument()
    await user.type(password(), 'again')
    await user.click(submit())
    expect(await screen.findByText(t('login.errors.tooManySeconds', { count: 30 }))).toBeInTheDocument()
  })

  it('không phải Admin → /403 và trạng thái forbidden', async () => {
    const { router, user } = setup(vi.fn().mockRejectedValue(new NotAdminError()))
    await fill(user)
    await user.click(submit())
    await waitFor(() => expect(router.state.location.pathname).toBe('/403'))
    expect(useSession.getState().status).toBe('forbidden')
  })

  it('tạm khóa: đếm lùi theo giây, khóa nút, hết giờ thì bật lại và bỏ banner', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const until = new Date(Date.now() + 90_000).toISOString()
    const { user } = setup(vi.fn().mockRejectedValue(new ApiRequestError(423, 'ACCOUNT_LOCKED', 'x', { lockedUntil: until })), { delay: 0 })
    await fill(user)
    await user.click(submit())
    expect(await screen.findByText(new RegExp(t('login.errors.lockedWaitMinutes', { count: 2 })))).toBeInTheDocument()
    expect(submit()).toBeDisabled()
    await act(() => vi.advanceTimersByTimeAsync(40_000))
    expect(await screen.findByText(new RegExp(t('login.errors.lockedWaitSeconds', { count: 50 })))).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(51_000))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(submit()).toBeEnabled()
  })

  it('tạm khóa theo tài khoản: đổi sang email khác thì ẩn banner và bật nút, quay lại thì hiện lại', async () => {
    const until = new Date(Date.now() + 5 * 60_000).toISOString()
    const login = vi.fn().mockRejectedValue(new ApiRequestError(423, 'ACCOUNT_LOCKED', 'x', { lockedUntil: until }))
    const { user } = setup(login)
    await fill(user, 'locked@pela.vn')
    await user.click(submit())
    expect(await screen.findByText(new RegExp(t('login.errors.locked')))).toBeInTheDocument()
    expect(submit()).toBeDisabled()
    expect(email().value).toBe('locked@pela.vn')
    expect(password().value).toBe('secret')

    await user.clear(email())
    await user.type(email(), 'other@pela.vn')
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(submit()).toBeEnabled()

    await user.clear(email())
    await user.type(email(), '  Locked@PELA.vn ')
    expect(await screen.findByText(new RegExp(t('login.errors.lockedWaitMinutes', { count: 5 })))).toBeInTheDocument()
    expect(submit()).toBeDisabled()
  })

  it('429 giữ nguyên cả email và mật khẩu, không đổi focus; chỉ sai thông tin mới xóa mật khẩu', async () => {
    const { user } = setup(vi.fn().mockRejectedValue(new ApiRequestError(429, 'RATE', 'x', undefined, 30)))
    await fill(user)
    await user.click(submit())
    expect(await screen.findByText(t('login.errors.tooManySeconds', { count: 30 }))).toBeInTheDocument()
    expect(email().value).toBe('admin@pela.vn')
    expect(password().value).toBe('secret')
    expect(password()).not.toHaveFocus()
  })

  it('đang đăng nhập: hai ô readOnly (giữ giá trị), mở lại khi có kết quả', async () => {
    let reject!: (e: unknown) => void
    const { user } = setup(vi.fn(() => new Promise<AdminMe>((_, r) => (reject = r))))
    await fill(user)
    await user.click(submit())
    expect(email()).toHaveAttribute('readonly')
    expect(password()).toHaveAttribute('readonly')
    expect(email().value).toBe('admin@pela.vn')
    reject(new ApiRequestError(0, 'NETWORK', 'x'))
    await waitFor(() => expect(email()).not.toHaveAttribute('readonly'))
    expect(password()).not.toHaveAttribute('readonly')
  })

  it('hiện thông báo phiên hết hạn kèm giữ redirect', () => {
    useSession.setState({ notice: 'expired' })
    setup(vi.fn())
    expect(screen.getByRole('alert')).toHaveTextContent(t('login.sessionExpired'))
  })
})
