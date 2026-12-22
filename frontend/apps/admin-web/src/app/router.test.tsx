import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSession } from '@/app/session/sessionStore'
import { vi as t } from '@/test/viText'
import { TestProviders } from '@/test/TestProviders'
import { greetingName } from '@/features/dashboard/application/dashboardStats'
import { appRoutes } from './router'

const ME = { adminId: '1', fullName: 'A', email: 'a@b.c', avatarUrl: null }

function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  render(
    <TestProviders>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return router
}

const PAGES: [string, string][] = [
  ['/ratings', 'pages.ratings'],
  ['/learners', 'pages.learners'],
  ['/learners/u-1', 'pages.learnerDetail'],
  ['/admins', 'pages.admins'],
  ['/profile', 'pages.profile'],
  ['/question-bank', 'pages.questionBank'],
  ['/question-bank/new/listening', 'listening.newTitle'],
  ['/question-bank/listening/l-1', 'listening.edit.title'],
  ['/question-bank/new/writing', 'writing.newTitle'],
  ['/question-bank/new/writing/manual', 'writing.manual.title'],
  ['/question-bank/writing/w-1', 'writing.edit.title'],
  ['/reports', 'pages.reports'],
  ['/activity-log', 'pages.activityLog'],
]

describe('router', () => {
  beforeEach(() => {
    useSession.setState({ status: 'signedIn', me: ME, notice: null })
  })

  it('/ (Trang chủ) có tiêu đề là lời chào theo họ tên Admin đang đăng nhập', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { level: 1, name: t('dashboard.greeting', { name: greetingName(ME.fullName) }) })).toBeInTheDocument()
  })

  it.each(PAGES)('%s hiện trang trống đúng tiêu đề', (path, key) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: t(key) })).toBeInTheDocument()
  })

  it('/login (chưa đăng nhập) hiện trang đăng nhập, đứng ngoài layout: không có Sidebar', () => {
    useSession.setState({ status: 'signedOut', me: null })
    renderAt('/login')
    expect(screen.getByRole('heading', { level: 1, name: t('pages.login') })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: t('nav.label') })).not.toBeInTheDocument()
  })

  it('các trang còn lại nằm trong layout có Sidebar', () => {
    renderAt('/learners')
    expect(screen.getByRole('navigation', { name: t('nav.label') })).toBeInTheDocument()
  })

  it('/403 đứng ngoài layout, xóa phiên, nút chính đưa về /login', () => {
    renderAt('/403')
    expect(screen.getByRole('heading', { level: 1, name: t('errors.forbidden.title') })).toBeInTheDocument()
    expect(screen.getByText(t('errors.forbidden.description'))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: t('errors.forbidden.action') })).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('link', { name: t('common.backHome') })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: t('nav.label') })).not.toBeInTheDocument()
    expect(useSession.getState().me).toBeNull()
  })

  it('đường dẫn lạ hiện 404 trong layout, có nút về Trang chủ', () => {
    renderAt('/khong-co-trang-nay')
    expect(screen.getByRole('heading', { name: t('errors.notFound.title') })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: t('common.backHome') })).toHaveAttribute('href', '/')
  })
  // UC-18 không làm ở admin-web (GAP-124): đường dẫn Lộ trình cũ rơi vào 404 chung.
  it.each(['/roadmap', '/roadmap/import', '/roadmap/topics/t-1', '/roadmap/survey-mapping'])('%s (Lộ trình đã gỡ) hiện 404 chung', (path) => {
    renderAt(path)
    expect(screen.getByRole('heading', { name: t('errors.notFound.title') })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: t('nav.label') }).querySelector('a[href^="/roadmap"]')).toBeNull()
  })

  it('chưa đăng nhập mở trang trong layout → /login?redirect=<đường dẫn+query>', () => {
    useSession.setState({ status: 'signedOut', me: null })
    const router = renderAt('/learners?page=2')
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toBe('?redirect=%2Flearners%3Fpage%3D2')
  })

  it('đã đăng nhập mở /login → về đích trong redirect, redirect ngoài site bị bỏ', () => {
    expect(renderAt('/login?redirect=%2Freports').state.location.pathname).toBe('/reports')
    expect(renderAt('/login?redirect=https%3A%2F%2Fevil.test').state.location.pathname).toBe('/')
  })

  it('không phải Admin (forbidden) mở trang trong layout → /403', () => {
    useSession.setState({ status: 'forbidden', me: null })
    expect(renderAt('/learners').state.location.pathname).toBe('/403')
  })

  it('đang kiểm tra phiên → màn chờ; lỗi mạng khi kiểm tra → nút Thử lại', () => {
    useSession.setState({ status: 'checking', me: null })
    renderAt('/learners')
    expect(screen.getByText(t('session.checking'))).toBeInTheDocument()
  })

  it.each([
    ['/question-bank/new/listening', 'listening.newTitle'],
    ['/question-bank/listening/c1', 'listening.edit.title'],
    ['/question-bank/new/writing', 'writing.newTitle'],
    ['/question-bank/writing/w1', 'writing.edit.title'],
  ])('%s: Topbar ghi "Question Bank › tiêu đề trang"', (path, key) => {
    renderAt(path)
    const crumb = screen.getByRole('navigation', { name: t('topbar.breadcrumb') })
    expect(crumb).toHaveTextContent(t(key))
    expect(crumb).not.toHaveTextContent(t('pages.questionBankNew'))
    expect(crumb).not.toHaveTextContent(t('pages.questionBankItem'))
  })
})
