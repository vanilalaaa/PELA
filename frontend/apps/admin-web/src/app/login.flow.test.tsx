import { createMemoryTokenStore, type TokenStore } from '@pela/api-contract'
import adminAuth from '@pela/fixtures/mock/admin-auth.json'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { createAuthUseCases } from '@/features/auth/application/authUseCases'
import { createApiAuthRepository } from '@/features/auth/infrastructure/ApiAuthRepository'
import { LoginPage } from '@/features/auth/presentation/LoginPage'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import { createServerClock } from '@/core/infrastructure/http/serverClock'
import { createMockApi } from './mockApi'
import { GuestGuard, RoleGuard } from './session/guards'
import { useSession } from './session/sessionStore'
import { toSession } from './session/toSession'

/** Đăng nhập thật qua form với server giả xác thực (không ghi sẵn token): đúng, sai, khóa, 403, hết phiên, redirect. */
const PW = adminAuth.password

function setup(path = '/login') {
  const tokenStore: TokenStore = createMemoryTokenStore()
  const mock = createMockApi({
    tokenStore,
    serverClock: createServerClock(),
    onSessionExpired: () => useSession.getState().signOut('expired'),
    onBlocked: (reason) => {
      void tokenStore.clear()
      if (reason === 'notAdmin') useSession.getState().forbid()
      else useSession.getState().signOut('inactive')
    },
    storage: null,
    scenario: null,
    latencyMs: 0,
  })
  const auth = createAuthUseCases(createApiAuthRepository(mock.client), tokenStore)
  const router = createMemoryRouter(
    [
      { element: <GuestGuard />, children: [{ path: '/login', element: <LoginPage /> }] },
      { path: '/403', element: <p>trang 403</p> },
      { element: <RoleGuard />, children: [{ path: '/', element: <p>trang chủ</p> }, { path: '/admins', element: <p>trang danh bạ</p> }] },
    ],
    { initialEntries: [path] },
  )
  render(
    <TestProviders auth={auth}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { router, tokenStore, auth, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}
async function signIn(user: ReturnType<typeof userEvent.setup>, email: string, password = PW) {
  await user.type(await screen.findByLabelText(t('login.email')), email)
  await user.type(screen.getByLabelText(t('login.password')), password)
  await user.click(screen.getByRole('button', { name: t('login.submit') }))
}

describe('Đăng nhập qua server giả', () => {
  beforeEach(() => useSession.setState({ status: 'signedOut', me: null, notice: null }))

  it('đúng: lưu token, vào Trang chủ, phiên là Admin Trần Thu Hà', async () => {
    const { router, tokenStore, user } = setup()
    await signIn(user, 'admin@pela.vn')
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(useSession.getState().status).toBe('signedIn')
    expect(useSession.getState().me).toMatchObject({ fullName: 'Trần Thu Hà', adminId: 'ad000000-0000-4000-8000-000000000001' })
    expect((await tokenStore.get())?.accessToken).toMatch(/^mock-access:admin@pela\.vn:/)
  })

  it('redirect: vào trang cần đăng nhập thì chuyển về /login?redirect=… và quay lại đúng trang sau khi đăng nhập', async () => {
    const { router, user } = setup('/admins')
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(router.state.location.search).toBe('?redirect=%2Fadmins')
    await signIn(user, 'admin@pela.vn')
    await waitFor(() => expect(router.state.location.pathname).toBe('/admins'))
  })

  it('E1: sai mật khẩu và tài khoản lạ báo chung, xóa ô mật khẩu, không để lại token', async () => {
    const { tokenStore, user } = setup()
    await signIn(user, 'admin@pela.vn', 'sai-mat-khau')
    expect(await screen.findByText(t('login.errors.invalidCredentials'))).toBeInTheDocument()
    expect((screen.getByLabelText(t('login.password')) as HTMLInputElement).value).toBe('')
    expect(await tokenStore.get()).toBeNull()
    expect(useSession.getState().status).toBe('signedOut')
  })

  it('E3: tạm khóa 15 phút kèm thời gian còn lại, nút Đăng nhập bị khóa', async () => {
    const { user } = setup()
    await signIn(user, 'locked@pela.vn')
    expect(await screen.findByText(/Tài khoản tạm khóa đăng nhập do nhập sai nhiều lần/)).toBeInTheDocument()
    // Thời gian còn lại được tính sau lần vẽ đầu (đếm lùi theo giờ server), nên chờ thay vì đọc ngay.
    expect(await screen.findByText(/Có thể thử lại sau 1[45] phút nữa/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('login.submit') })).toBeDisabled()
  })

  it('E2: tài khoản người học đăng nhập được nhưng bị 403 ADMIN_REQUIRED → /403, xóa token', async () => {
    const { router, tokenStore, user } = setup()
    await signIn(user, 'learner@pela.vn')
    await waitFor(() => expect(router.state.location.pathname).toBe('/403'))
    expect(await tokenStore.get()).toBeNull()
    expect(useSession.getState().status).toBe('forbidden')
  })

  it('tài khoản không hoạt động (403 ACCOUNT_SUSPENDED)', async () => {
    const a = setup()
    await signIn(a.user, 'inactive@pela.vn')
    expect(await screen.findByText(t('login.errors.inactive'))).toBeInTheDocument()
  })

  it('503 → câu lỗi máy chủ', async () => {
    const { user } = setup()
    await signIn(user, 'server@pela.vn')
    expect(await screen.findByText(t('login.errors.server'))).toBeInTheDocument()
  })

  it('429 → "thử lại sau 30 giây" từ header Retry-After', async () => {
    const { user } = setup()
    await signIn(user, 'ratelimit@pela.vn')
    expect(await screen.findByText(t('login.errors.tooManySeconds', { count: 30 }))).toBeInTheDocument()
  })

  it('mất mạng (fetch bị từ chối) → câu lỗi mạng', async () => {
    const { user } = setup()
    await signIn(user, 'offline@pela.vn')
    expect(await screen.findByText(t('login.errors.network'))).toBeInTheDocument()
  })

  it('phiên hết hạn: đăng nhập được, lần khôi phục sau bị 401, làm mới cũng bị từ chối → đăng xuất kèm thông báo "hết hạn"', async () => {
    const { auth, user } = setup()
    await signIn(user, 'expired@pela.vn')
    await waitFor(() => expect(useSession.getState().status).toBe('signedIn'))
    await expect(auth.loadSession()).rejects.toMatchObject({ status: 401 })
    expect(useSession.getState().status).toBe('signedOut')
    expect(useSession.getState().notice).toBe('expired')
  })

  it('khôi phục phiên và đăng xuất: loadSession trả đúng Admin, logout xóa token', async () => {
    const { auth, tokenStore, user } = setup()
    await signIn(user, 'admin@pela.vn')
    await waitFor(() => expect(useSession.getState().status).toBe('signedIn'))
    expect(toSession((await auth.loadSession())!).fullName).toBe('Trần Thu Hà')
    await auth.logout()
    expect(await tokenStore.get()).toBeNull()
    expect(await auth.loadSession()).toBeNull()
  })
})
