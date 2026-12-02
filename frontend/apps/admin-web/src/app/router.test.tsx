import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { vi as t } from '@/test/viText'
import { appRoutes } from './router'

function renderAt(path: string) {
  render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: [path] })} />)
}

const PAGES: [string, string][] = [
  ['/', 'pages.dashboard'],
  ['/ratings', 'pages.ratings'],
  ['/learners', 'pages.learners'],
  ['/learners/u-1', 'pages.learnerDetail'],
  ['/admins', 'pages.admins'],
  ['/profile', 'pages.profile'],
  ['/roadmap', 'pages.roadmap'],
  ['/roadmap/import', 'pages.roadmapImport'],
  ['/roadmap/topics/t-1', 'pages.topicDetail'],
  ['/roadmap/survey-mapping', 'pages.surveyMapping'],
  ['/question-bank', 'pages.questionBank'],
  ['/question-bank/new/listening', 'pages.questionBankNew'],
  ['/question-bank/listening/l-1', 'pages.questionBankItem'],
  ['/reports', 'pages.reports'],
  ['/activity-log', 'pages.activityLog'],
  ['/login', 'pages.login'],
]

describe('router', () => {
  it.each(PAGES)('%s hiện trang trống đúng tiêu đề', (path, key) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: t(key) })).toBeInTheDocument()
  })

  it('/login đứng ngoài layout: không có Sidebar', () => {
    renderAt('/login')
    expect(screen.queryByRole('navigation', { name: t('nav.label') })).not.toBeInTheDocument()
  })

  it('các trang còn lại nằm trong layout có Sidebar', () => {
    renderAt('/learners')
    expect(screen.getByRole('navigation', { name: t('nav.label') })).toBeInTheDocument()
  })

  it('/403 hiện trang không có quyền kèm nút về Trang chủ', () => {
    renderAt('/403')
    expect(screen.getByRole('heading', { name: t('errors.forbidden.title') })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: t('common.backHome') })).toHaveAttribute('href', '/')
  })

  it('đường dẫn lạ hiện 404', () => {
    renderAt('/khong-co-trang-nay')
    expect(screen.getByRole('heading', { name: t('errors.notFound.title') })).toBeInTheDocument()
  })
})
