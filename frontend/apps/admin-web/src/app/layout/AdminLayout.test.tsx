import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Link, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSession } from '@/app/session/sessionStore'
import { vi as t } from '@/test/viText'
import { TestProviders } from '@/test/TestProviders'
import { AdminLayout } from './AdminLayout'
import { PageHeader } from '@/core/ui/page-header'
import type { RouteHandle } from './routeHandle'

const page = (key: string) => () => (
  <div>
    <PageHeader title={t(`pages.${key}`)} />
    <Link to="/learners">go</Link>
  </div>
)

function renderAt(path: string) {
  const routes = [
    {
      element: <AdminLayout />,
      children: [
        { path: '/', element: page('dashboard')(), handle: { titleKey: 'pages.dashboard', nav: 'home' } satisfies RouteHandle },
        { path: '/ratings', element: page('ratings')(), handle: { titleKey: 'pages.ratings', nav: 'home', child: true } satisfies RouteHandle },
        { path: '/learners', element: page('learners')(), handle: { titleKey: 'pages.learners', nav: 'learners' } satisfies RouteHandle },
        { path: '/profile', element: page('profile')(), handle: { titleKey: 'pages.profile' } satisfies RouteHandle },
        { path: '/login', element: <p>login</p> },
      ],
    },
  ]
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <TestProviders>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return router
}

beforeEach(() => {
  useSession.setState({ me: { adminId: '1', fullName: 'Trần Thu Hà', email: 'a@b.c', avatarUrl: null } })
})

describe('AdminLayout: Sidebar', () => {
  it('có đúng 6 mục theo thứ tự SRS, không có Lộ trình (UC-18 không làm ở admin-web)', () => {
    renderAt('/')
    const labels = sidebarLinks().map((a) => a.textContent)
    expect(labels).toEqual([
      t('nav.home'),
      t('nav.learners'),
      t('nav.admins'),
      t('nav.questionBank'),
      t('nav.reports'),
      t('nav.activityLog'),
    ])
  })

  it('tô mục đang mở bằng aria-current; /ratings vẫn tô Trang chủ', () => {
    renderAt('/ratings')
    expect(screen.getByRole('link', { name: t('nav.home') })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: t('nav.learners') })).not.toHaveAttribute('aria-current')
  })

  it('Hồ sơ của tôi không tô mục Sidebar nào', () => {
    renderAt('/profile')
    const current = sidebarLinks().filter((a) => a.getAttribute('aria-current') === 'page')
    expect(current).toEqual([])
  })
})

function sidebarLinks() {
  return Array.from(screen.getByRole('navigation', { name: t('nav.label') }).querySelectorAll('a'))
}

describe('AdminLayout: tiêu đề, focus, bỏ qua', () => {
  it('document.title theo route', async () => {
    renderAt('/learners')
    await waitFor(() => expect(document.title).toBe(`${t('pages.learners')} · PELA Admin`))
  })

  it('đổi route thì focus về h1 của trang mới', async () => {
    renderAt('/')
    await userEvent.click(screen.getByRole('link', { name: 'go' }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: t('pages.learners') })).toHaveFocus())
  })

  it('có liên kết "Bỏ qua tới nội dung chính" là phần tử Tab đầu tiên và đưa focus vào main', async () => {
    renderAt('/')
    await userEvent.tab()
    const skip = screen.getByRole('link', { name: t('app.skipToContent') })
    expect(skip).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('main')).toHaveFocus()
  })
})

describe('AdminLayout: Topbar', () => {
  it('trang cấp một không hiện đường dẫn', () => {
    renderAt('/learners')
    expect(screen.queryByRole('navigation', { name: t('topbar.breadcrumb') })).not.toBeInTheDocument()
  })

  it('trang con hiện "Mục cha › Trang con"', () => {
    renderAt('/ratings')
    const crumbs = screen.getByRole('navigation', { name: t('topbar.breadcrumb') })
    expect(crumbs).toHaveTextContent(`${t('nav.home')}${t('pages.ratings')}`)
    expect(crumbs.querySelector('[aria-current="page"]')).toHaveTextContent(t('pages.ratings'))
  })

  it('OfflineBanner nằm trong layout, ngay dưới Topbar (hiện trên mọi trang)', () => {
    renderAt('/learners')
    act(() => {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false })
      window.dispatchEvent(new Event('offline'))
    })
    const header = screen.getByRole('banner')
    expect(header.nextElementSibling).toHaveTextContent(t('state.offline.message'))
    act(() => {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true })
      window.dispatchEvent(new Event('online'))
    })
  })

  it('avatar mở menu có Hồ sơ của tôi và Đăng xuất', async () => {
    renderAt('/learners')
    await userEvent.click(screen.getByRole('button', { name: t('topbar.userMenu') }))
    expect(screen.getByRole('menuitem', { name: t('topbar.myProfile') })).toHaveAttribute('href', '/profile')
    expect(screen.getByRole('menuitem', { name: t('topbar.logout') })).toBeInTheDocument()
  })

  it('Đăng xuất xóa phiên và về /login', async () => {
    const router = renderAt('/')
    await userEvent.click(screen.getByRole('button', { name: t('topbar.userMenu') }))
    await userEvent.click(screen.getByRole('menuitem', { name: t('topbar.logout') }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(useSession.getState().me).toBeNull()
  })
})
