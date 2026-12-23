import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import data from '@pela/fixtures/mock/learners-admin.json'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLearnersUseCases } from '@/features/learners/application/learnersUseCases'
import { createMockLearners, type MockLearners } from '@/features/learners/infrastructure/mock/createMockLearners'
import { sampleId, seedId } from '@/features/learners/infrastructure/mock/mockLearnersStore'
import { LearnerDetailPage } from '@/features/learners/presentation/LearnerDetailPage'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'

/** Chi tiết Tài khoản người học đầu-cuối với server giả. Hôm nay = 03/12/2026. */
const NOW = Date.parse('2026-12-03T05:00:00Z')

function setup(path: string, opts: { mock?: MockLearners } = {}) {
  const mock = opts.mock ?? createMockLearners()
  const router = createMemoryRouter(
    [
      { path: '/learners', element: <p>danh sách</p> },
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

describe('Chi tiết Tài khoản người học', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: NOW }))
  afterEach(() => vi.useRealTimers())

  it('hồ sơ, tiến độ (streak, sao, bài hoàn thành) và trạng thái đúng như server trả', async () => {
    setup(`/learners/${seedId(1)}`)
    const profile = await screen.findByRole('region', { name: t('learners.detail.profile') })
    expect(within(profile).getByRole('heading', { name: 'Minh Anh Demo' })).toBeInTheDocument()
    expect(within(profile).getByText('Đang hoạt động')).toBeInTheDocument()
    expect(within(profile).getByText('learner1@pela.local')).toBeInTheDocument()
    expect(within(profile).getByText('demo_minhanh')).toBeInTheDocument()
    expect(within(profile).getByText('04/10/2026')).toBeInTheDocument()
    expect(within(profile).getByText('45 ngày')).toBeInTheDocument()
    expect(within(profile).getByText('142')).toBeInTheDocument()
    expect(within(profile).getByText('18 bài')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: t('pages.learnerDetail') })).toBeInTheDocument()
  })

  it('tab Hoạt động gần đây liệt kê hoạt động kèm sao và thời điểm', async () => {
    setup(`/learners/${seedId(1)}`)
    const list = await screen.findByRole('list', { name: t('learners.detail.tabs.activity') })
    const items = within(list).getAllByRole('listitem')
    expect(items.length).toBeGreaterThan(0)
    expect(items[0]).toHaveTextContent(/\+\d sao|Chưa đạt Final Test/)
    expect(items[0]).toHaveTextContent(/\d{2}:\d{2} \d{2}\/\d{2}\/\d{4}/)
  })

  it('hoạt động theo openapi sau #48: Bài học kèm Topic và thứ tự Lesson; Final Test kèm Đạt hoặc Chưa đạt, không có sao', async () => {
    setup(`/learners/${seedId(1)}`)
    const list = await screen.findByRole('list', { name: t('learners.detail.tabs.activity') })
    const items = within(list).getAllByRole('listitem')
    const finalTest = items.find((li) => li.textContent?.startsWith(t('learners.detail.source.final_test')))
    expect(finalTest).toBeDefined()
    expect(finalTest!.textContent).toMatch(new RegExp(`${t('learners.detail.finalTestPassed')}|${t('learners.detail.finalTestFailed')}`))
    expect(finalTest!.textContent).not.toMatch(/sao/)
    const lesson = items.find((li) => li.textContent?.startsWith(t('learners.detail.source.lesson')))
    expect(lesson?.textContent).toMatch(new RegExp(`${t('learners.detail.lessonOrder', { n: 1 }).replace('1', '\\d')}`))
  })

  it('tab Report nằm trên URL: report về họ (kèm số đang mở) và report do họ gửi; ở tab Hoạt động không hiện', async () => {
    const { user, router } = setup(`/learners/${seedId(6)}`)
    await screen.findByRole('region', { name: t('learners.detail.profile') })
    expect(screen.queryByText(t('learners.detail.reports.about'))).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: t('learners.detail.tabs.reports') }))
    expect(router.state.location.search).toBe('?tab=reports')
    const about = await screen.findByRole('region', { name: t('learners.detail.reports.about') })
    expect(about).toHaveTextContent('2 report, 1 đang mở')
    expect(within(about).getByText('Tên không phù hợp')).toBeInTheDocument()
    expect(within(about).getByText('Đang mở')).toBeInTheDocument()
    expect(within(about).getByText('Đã bỏ qua')).toBeInTheDocument()
    const by = screen.getByRole('region', { name: t('learners.detail.reports.by') })
    expect(by).toHaveTextContent(t('learners.detail.reports.none'))
  })

  it('mở thẳng ?tab=reports; mỗi loại tối đa 10 report gần nhất kèm tổng số', async () => {
    const mock = createMockLearners()
    setup(`/learners/${sampleId(data.sample.manyReports.targetIndex + 1)}?tab=reports`, { mock })
    const about = await screen.findByRole('region', { name: t('learners.detail.reports.about') })
    expect(about).toHaveTextContent('13 report, 2 đang mở')
    expect(within(about).getAllByRole('listitem')).toHaveLength(10)
    expect(within(about).getByText('Hiển thị 10 report gần nhất trên tổng 13.')).toBeInTheDocument()
  })

  it('đang bị đình chỉ: hiện lý do người học sẽ thấy và thời hạn', async () => {
    setup(`/learners/${seedId(8)}`)
    const profile = await screen.findByRole('region', { name: t('learners.detail.profile') })
    expect(within(profile).getByText('Đang bị đình chỉ')).toBeInTheDocument()
    expect(within(profile).getByText('Đến 09/12/2026')).toBeInTheDocument()
    expect(within(profile).getByText('Spam trong lời mời kết bạn')).toBeInTheDocument()
  })

  it('Chờ xóa: ghi ngày xóa vĩnh viễn và chỉ xem (không có nút thao tác)', async () => {
    const mock = createMockLearners()
    const pending = (await mock.learners.list({ q: '', status: 'pending_deletion', cefrLevel: null, from: null, to: null, sort: null, page: 1, pageSize: 20 })).items[0]!
    setup(`/learners/${pending.userId}`, { mock })
    const profile = await screen.findByRole('region', { name: t('learners.detail.profile') })
    expect(within(profile).getAllByText('Chờ xóa').length).toBeGreaterThan(0)
    expect(within(profile).getByText(t('learners.detail.pendingDeletion'))).toBeInTheDocument()
    expect(profile).toHaveTextContent(/xóa vĩnh viễn ngày \d{2}\/\d{2}\/\d{4}/)
    expect(screen.queryByRole('button', { name: /đình chỉ|xóa tài khoản/i })).not.toBeInTheDocument()
  })

  it('id của Admin và id không tồn tại cùng cho "Không tìm thấy", không lộ là Admin (UC-16 E1)', async () => {
    const mock = createMockLearners()
    for (const id of [mock.adminId, '00000000-0000-4000-8000-000000000999']) {
      const { router } = setup(`/learners/${id}`, { mock })
      expect(await screen.findByText(t('learners.errors.notFound'))).toBeInTheDocument()
      expect(screen.getByText(t('learners.errors.notFoundBody'))).toBeInTheDocument()
      expect(screen.queryByText(/admin/i)).not.toBeInTheDocument()
      expect(router.state.location.pathname).toBe(`/learners/${id}`)
      cleanup()
    }
  })

  it('lỗi tải khác 404: báo lỗi có Thử lại và tải lại được', async () => {
    const mock = createMockLearners()
    const get = vi.spyOn(mock.learners, 'get').mockRejectedValueOnce(new Error('boom'))
    const { user } = setup(`/learners/${seedId(2)}`, { mock })
    expect(await screen.findByRole('alert')).toHaveTextContent(t('state.error.title'))
    await user.click(screen.getByRole('button', { name: t('common.retry') }))
    expect(await screen.findByRole('heading', { name: 'Bao Demo' })).toBeInTheDocument()
    expect(get).toHaveBeenCalledTimes(2)
  })

  it('"Quay lại danh sách" về /learners', async () => {
    const { user, router } = setup(`/learners/${seedId(2)}`)
    await screen.findByRole('heading', { name: 'Bao Demo' })
    await user.click(screen.getByRole('link', { name: t('learners.detail.back') }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/learners'))
  })
})
