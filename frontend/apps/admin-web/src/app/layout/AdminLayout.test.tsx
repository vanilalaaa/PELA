import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Link, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSession } from '@/app/session/sessionStore'
import { vi as t } from '@/test/viText'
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
        { path: '/ratings', element: page('ratings')(), handle: { titleKey: 'pages.ratings', nav: 'home' } satisfies RouteHandle },
        { path: '/learners', element: page('learners')(), handle: { titleKey: 'pages.learners', nav: 'learners' } satisfies RouteHandle },
        { path: '/profile', element: page('profile')(), handle: { titleKey: 'pages.profile' } satisfies RouteHandle },
        { path: '/login', element: <p>login</p> },
      ],
    },
  ]
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(() => {
  useSession.setState({ me: { adminId: '1', fullName: 'Trần Thu Hà', email: 'a@b.c', avatarUrl: null } })
})

describe('AdminLayout: Sidebar', () => {
  it('có đúng 7 mục theo thứ tự SRS', () => {
    renderAt('/')
    const labels = within7().map((a) => a.textContent)
    expect(labels).toEqual([
      t('nav.home'),
      t('nav.learners'),
      t('nav.admins'),
      t('nav.roadmap'),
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
    const current = within7().filter((a) => a.getAttribute('aria-current') === 'page')
    expect(current).toEqual([])
  })
})

function within7() {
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
  it('hiện breadcrumb nhóm › trang và avatar; menu có Hồ sơ của tôi và Đăng xuất', async () => {
    renderAt('/learners')
    expect(screen.getByRole('navigation', { name: t('topbar.breadcrumb') })).toHaveTextContent(t('pages.learners'))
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
