import { createMemoryTokenStore } from '@pela/api-contract'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createServerClock } from '@/core/infrastructure/http/serverClock'
import { ActivityLogPage } from '@/features/activity-log/presentation/ActivityLogPage'
import { DashboardPage } from '@/features/dashboard/presentation/DashboardPage'
import { RatingsPage } from '@/features/dashboard/presentation/RatingsPage'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import { wireAdminDirectory } from './adminDirectoryWiring'
import { wireDashboard } from './dashboardWiring'
import { createMockApi } from './mockApi'
import { useSession } from './session/sessionStore'

/** Dashboard, Đánh giá app và tô sáng ở Nhật ký, đầu-cuối với server giả (cùng client và dữ liệu như khi chạy mock). */
async function setup(path = '/', opts: { scenario?: string | null; apiMode?: boolean; latencyMs?: number } = {}) {
  const tokenStore = createMemoryTokenStore()
  await tokenStore.set({ accessToken: 'mock-access:admin@pela.vn:1', refreshToken: 'mock-refresh:admin@pela.vn:1' })
  const mock = createMockApi({ tokenStore, serverClock: createServerClock(), onSessionExpired: vi.fn(), onBlocked: vi.fn(), storage: null, scenario: opts.scenario ?? null, latencyMs: opts.latencyMs ?? 0 })
  const dash = wireDashboard({ client: mock.client, mock: !opts.apiMode })
  const dir = await wireAdminDirectory({ client: null, loadMock: async () => ({ server: mock.directory, client: mock.client }) })
  const router = createMemoryRouter(
    [
      { path: '/', element: <DashboardPage /> },
      { path: '/ratings', element: <RatingsPage /> },
      { path: '/activity-log', element: <ActivityLogPage /> },
      { path: '/learners', element: <p>trang tài khoản</p> },
    ],
    { initialEntries: [path] },
  )
  render(
    <TestProviders dashboard={dash.dashboard} appRatings={dash.appRatings} activityLog={dir.activityLog}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { router, mock, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}
const search = (r: ReturnType<typeof createMemoryRouter>) => new URLSearchParams(r.state.location.search)
/** Chờ số liệu tải xong (thẻ Tổng người học đã có). */
const loaded = () => screen.findByRole('link', { name: new RegExp(t('dashboard.cards.learners')) })

describe('Dashboard', () => {
  beforeEach(() => useSession.setState({ status: 'signedIn', me: { adminId: 'ad000000-0000-4000-8000-000000000001', fullName: 'Trần Thu Hà', email: 'admin@pela.vn', avatarUrl: null } }))
  afterEach(() => {
    useSession.setState({ status: 'checking', me: null })
    vi.useRealTimers()
  })

  it('lời chào theo họ tên, giờ cập nhật, 3 thẻ số liệu đúng định dạng và dẫn đúng trang', async () => {
    await setup()
    expect(await screen.findByRole('heading', { level: 1, name: t('dashboard.greeting', { name: 'Thu Hà' }) })).toBeInTheDocument()
    expect(await screen.findByText(/^Số liệu cập nhật lúc \d{2}:\d{2} · \d{2}\/\d{2}\/\d{4}$/)).toBeInTheDocument()
    const learners = screen.getByRole('link', { name: new RegExp(t('dashboard.cards.learners')) })
    expect(learners).toHaveAttribute('href', '/learners')
    expect(within(learners).getByText('48')).toBeInTheDocument()
    const rating = screen.getByRole('link', { name: new RegExp(t('dashboard.cards.rating')) })
    expect(rating).toHaveAttribute('href', '/ratings')
    expect(within(rating).getByText(/^\d,\d$/)).toBeInTheDocument()
    expect(within(rating).getByText(t('dashboard.cards.ratingCount', { formatted: '45' }))).toBeInTheDocument()
  })

  it('mock có so sánh kỳ trước (API-71): viên %, cụm "so với …", đường kỳ trước trong bảng ẩn', async () => {
    await setup()
    await loaded()
    expect(screen.getAllByText(t('dashboard.cards.vsLastMonth')).length).toBe(2)
    expect(screen.getByText(/so với \d{2}\/\d{2} – \d{2}\/\d{2}/)).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: t('dashboard.previousRange.week') })).toBeInTheDocument()
  })

  it('đổi kỳ ghi lên URL; biểu đồ năm có 12 điểm; biểu đồ cấp độ một nhóm cột, không đổi theo kỳ', async () => {
    const { router, user } = await setup()
    await loaded()
    const levels = () => within(screen.getByRole('table', { name: t('dashboard.levels.title') })).getAllByRole('row').slice(1).map((r) => r.textContent)
    const before = levels()
    expect(before).toHaveLength(6)
    expect(within(screen.getByRole('table', { name: t('dashboard.levels.title') })).getAllByRole('columnheader')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: t('dashboard.periods.year') }))
    await waitFor(() => expect(search(router).get('range')).toBe('year'))
    await waitFor(() => expect(within(screen.getByRole('table', { name: t('dashboard.charts.newLearners') })).getAllByRole('row')).toHaveLength(13))
    expect(levels()).toEqual(before)
    expect(screen.getByText(t('dashboard.levels.note'))).toBeInTheDocument()
  })

  it('đổi Tuần → Năm: trong lúc tải dòng khoảng ngày vẫn của Tuần, nút Năm báo đang tải; tải xong mới đổi nhãn', async () => {
    const { user } = await setup('/', { latencyMs: 150 })
    await loaded()
    expect(screen.getByText(/^7 ngày gần nhất \d{2}\/\d{2} – \d{2}\/\d{2}\/\d{4}/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('dashboard.periods.year') }))
    expect(screen.getByRole('button', { name: t('dashboard.periods.year') })).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText(/^7 ngày gần nhất /)).toBeInTheDocument()
    expect(screen.queryByText(/^12 tháng gần nhất /)).not.toBeInTheDocument()
    expect(await screen.findByText(/^12 tháng gần nhất \d{2}\/\d{4} – \d{2}\/\d{4}/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('dashboard.periods.year') })).not.toHaveAttribute('aria-busy')
  })

  it('biểu đồ có thể dùng bàn phím: Tab vào thanh trượt, đọc số liệu của điểm', async () => {
    await setup()
    await loaded()
    const slider = screen.getByRole('slider', { name: t('dashboard.charts.newLearners') })
    act(() => slider.focus())
    // Tooltip vẽ theo bề rộng đo được (jsdom không đo được); nội dung điểm đọc qua aria-valuetext. Tooltip thử ở charts.test.
    expect(slider.getAttribute('aria-valuetext')).toMatch(/người/)
  })

  it('backend chưa có API-71 (không trả `previous`): ẩn viên %, cụm "so với …", đường kỳ trước', async () => {
    await setup('/', { scenario: 'noprevious' })
    await loaded()
    expect(screen.queryByText(t('dashboard.cards.vsLastMonth'))).not.toBeInTheDocument()
    expect(screen.queryByText(/so với \d{2}\/\d{2}/)).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: t('dashboard.previousRange.week') })).not.toBeInTheDocument()
    expect(screen.queryByText(t('dashboard.previousRange.week'))).not.toBeInTheDocument()
  })

  it('cảnh báo khi còn tài khoản chưa đồng bộ đình chỉ (pendingAuthSync > 0)', async () => {
    await setup('/', { scenario: 'authsync' })
    expect(await screen.findByText(t('dashboard.authSync', { count: 2 }))).toBeInTheDocument()
  })

  it('không có dữ liệu: biểu đồ hiện trạng thái rỗng, đánh giá "—" và "Chưa có đánh giá"', async () => {
    await setup('/', { scenario: 'empty' })
    expect(await screen.findByText(t('dashboard.charts.newLearnersEmpty'))).toBeInTheDocument()
    expect(screen.getByText(t('dashboard.levels.empty'))).toBeInTheDocument()
    expect(screen.getByText(t('dashboard.cards.noRating'))).toBeInTheDocument()
    expect(screen.getByText(t('dashboard.recent.empty'))).toBeInTheDocument()
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
  })

  it('lỗi tải: trạng thái lỗi với Thử lại', async () => {
    await setup('/', { scenario: 'error' })
    expect(await screen.findByText(t('state.error.title'))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('common.retry') })).toBeInTheDocument()
  })

  it('đổi kỳ mà lỗi (lần gọi thứ hai): giữ thẻ số liệu, chỉ khung biểu đồ báo lỗi; bộ chọn kỳ vẫn dùng được, Thử lại tải được', async () => {
    const { user } = await setup('/', { scenario: 'error-after-first' })
    await loaded()
    await user.click(screen.getByRole('button', { name: t('dashboard.periods.year') }))
    const charts = await screen.findByRole('region', { name: t('dashboard.charts.title') })
    expect(within(charts).getByText(t('state.error.title'))).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: new RegExp(t('dashboard.cards.learners')) })).getByText('48')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: t('dashboard.recent.title') })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('dashboard.periods.year') })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(charts).getByRole('button', { name: t('common.retry') }))
    expect(await screen.findByText(/^12 tháng gần nhất \d{2}\/\d{4} – /)).toBeInTheDocument()
    expect(screen.queryByText(t('state.error.title'))).not.toBeInTheDocument()
  })

  it('bấm một thao tác gần đây → Nhật ký trang 1, tô sáng đúng dòng rồi tự tắt sau 4 giây và bỏ tham số (replace)', async () => {
    const { router, user } = await setup()
    await loaded()
    const first = screen.getAllByRole('link', { name: /^Xem thao tác lúc/ })[0]!
    const logId = new URL(first.getAttribute('href')!, 'http://x').searchParams.get('highlight')!
    await user.click(first)
    await waitFor(() => expect(router.state.location.pathname).toBe('/activity-log'))
    await screen.findByRole('table', { name: t('activity.caption') })
    const row = await waitFor(() => {
      const r = document.querySelector(`tr[data-row-id="${logId}"]`)
      expect(r).toHaveAttribute('aria-current', 'true')
      return r!
    })
    expect(row).toHaveAttribute('data-highlighted', 'true')
    expect(row.textContent).toContain(first.textContent?.slice(0, 16) ?? '')
    await waitFor(() => expect(search(router).get('highlight')).toBeNull(), { timeout: 6000 })
    await waitFor(() => expect(document.querySelector(`tr[data-row-id="${logId}"]`)).not.toHaveAttribute('aria-current'))
    expect(router.state.historyAction).toBe('REPLACE')
  }, 15000)

  it('vào Nhật ký kèm bộ lọc và ?highlight=: bỏ bộ lọc, về trang 1; id không có trên trang thì báo và đóng được', async () => {
    const { router, user } = await setup('/activity-log?highlight=10600000-0000-4000-8000-000000000099&page=2&actionType=user.suspend')
    await waitFor(() => expect(search(router).get('actionType')).toBeNull())
    expect(search(router).get('page')).toBeNull()
    expect(await screen.findByText(t('activity.highlight.notFound'))).toBeInTheDocument()
    await waitFor(() => expect(search(router).get('highlight')).toBeNull())
    await user.click(screen.getByRole('button', { name: t('activity.highlight.close') }))
    expect(screen.queryByText(t('activity.highlight.notFound'))).not.toBeInTheDocument()
  })
})

describe('Đánh giá app', () => {
  it('mock: điểm trung bình, phân bố, biểu đồ theo thời gian, cột Học viên, lọc số sao (API-72)', async () => {
    const { router, user } = await setup('/ratings')
    expect(await screen.findByText(t('ratings.count', { formatted: '45' }))).toBeInTheDocument()
    expect(screen.getByText(t('ratings.count', { formatted: '45' }))).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: t('ratings.trendTitle') })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: t('ratings.cols.reviewer') })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('dashboard.periods.week') })).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText(t('ratings.filters.stars')), '3')
    await waitFor(() => expect(search(router).get('stars')).toBe('3'))
    await waitFor(() => {
      const rows = screen.getAllByRole('row').filter((r) => r.closest('table')?.getAttribute('aria-label') === t('ratings.caption')).slice(1)
      expect(rows.length).toBeGreaterThan(0)
      for (const r of rows) expect(within(r).getByText(t('ratings.starsAria', { count: 3 }))).toBeInTheDocument()
    })
  })

  it('đổi Tháng → Năm: trục và tooltip theo kỳ của dữ liệu xu hướng, không ghép nhãn tháng với điểm theo tuần', async () => {
    const { user } = await setup('/ratings', { latencyMs: 150 })
    await screen.findByText(t('ratings.count', { formatted: '45' }))
    const slider = () => screen.getByRole('slider', { name: t('ratings.trendTitle') })
    expect(slider().getAttribute('aria-valuetext')).toMatch(/^Tuần từ \d{2}\/\d{2}\./)
    await user.click(screen.getByRole('button', { name: t('dashboard.periods.year') }))
    expect(screen.getByRole('button', { name: t('dashboard.periods.year') })).toHaveAttribute('aria-busy', 'true')
    expect(slider().getAttribute('aria-valuetext')).toMatch(/^Tuần từ /)
    await waitFor(() => expect(slider().getAttribute('aria-valuetext')).toMatch(/^Tháng \d{1,2}\/\d{4}\./))
    const ticks = within(screen.getByRole('table', { name: t('ratings.trendTitle') })).getAllByRole('row').slice(1).map((r) => r.firstElementChild?.textContent)
    expect(new Set(ticks).size).toBe(ticks.length)
    expect(screen.getByRole('button', { name: t('dashboard.periods.year') })).not.toHaveAttribute('aria-busy')
  })

  it('đổi trang mà lỗi (lần gọi thứ hai): chỉ khung bảng báo lỗi, giữ Điểm TB, Phân bố sao, biểu đồ và bộ chọn kỳ', async () => {
    const { router, user } = await setup('/ratings', { scenario: 'error-after-first' })
    await screen.findByText(t('ratings.count', { formatted: '45' }))
    await user.click(screen.getByRole('button', { name: t('table.next') }))
    await waitFor(() => expect(search(router).get('page')).toBe('2'))
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText(t('state.error.title'))).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: t('ratings.trendTitle') })).queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText(t('ratings.count', { formatted: '45' }))).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: t('ratings.distribution') })).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: t('ratings.trendTitle') })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('dashboard.periods.year') })).toBeEnabled()
    await user.click(within(alert).getByRole('button', { name: t('common.retry') }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(screen.getAllByRole('row').filter((r) => r.closest('table')?.getAttribute('aria-label') === t('ratings.caption')).length).toBeGreaterThan(1)
  })

  it('đổi kỳ mà lỗi (lần gọi thứ hai): chỉ khung biểu đồ báo lỗi, bảng và thẻ tổng hợp giữ dữ liệu, bộ chọn kỳ vẫn dùng được', async () => {
    const { user } = await setup('/ratings', { scenario: 'error-after-first' })
    await screen.findByText(t('ratings.count', { formatted: '45' }))
    await user.click(screen.getByRole('button', { name: t('dashboard.periods.year') }))
    const trend = screen.getByRole('region', { name: t('ratings.trendTitle') })
    expect(await within(trend).findByRole('alert')).toBeInTheDocument()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByText(t('ratings.count', { formatted: '45' }))).toBeInTheDocument()
    expect(screen.getAllByRole('row').filter((r) => r.closest('table')?.getAttribute('aria-label') === t('ratings.caption')).length).toBeGreaterThan(1)
    await user.click(screen.getByRole('button', { name: t('dashboard.periods.month') }))
    await waitFor(() => expect(within(trend).queryByRole('alert')).not.toBeInTheDocument())
    expect(screen.getByRole('slider', { name: t('ratings.trendTitle') }).getAttribute('aria-valuetext')).toMatch(/^Tuần từ /)
  })

  it('bình luận chỉ có ở 1–3 sao; 4–5 sao hiện "—"', async () => {
    await setup('/ratings')
    await waitFor(() => expect(screen.getAllByText(t('ratings.starsAria', { count: 5 })).length).toBeGreaterThan(0))
    const table = screen.getByRole('table', { name: t('ratings.caption') })
    for (const r of within(table).getAllByRole('row').slice(1)) {
      const five = within(r).queryByText(t('ratings.starsAria', { count: 5 })) || within(r).queryByText(t('ratings.starsAria', { count: 4 }))
      if (five) expect(within(r).getByText(t('common.dash'))).toBeInTheDocument()
    }
  })

  it('chế độ API (chưa có API-72): không có lọc số sao, không có Tuần, không có cột Học viên', async () => {
    await setup('/ratings', { apiMode: true })
    await screen.findByRole('table', { name: t('ratings.caption') })
    expect(screen.queryByLabelText(t('ratings.filters.stars'))).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t('dashboard.periods.week') })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: t('ratings.cols.reviewer') })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('dashboard.periods.month') })).toHaveAttribute('aria-pressed', 'true')
  })

  it('không có đánh giá: "—", "Chưa có đánh giá", bảng rỗng', async () => {
    await setup('/ratings', { scenario: 'empty' })
    expect(await screen.findByText(t('ratings.empty.title'))).toBeInTheDocument()
    expect(screen.getAllByText(t('ratings.noRating')).length).toBeGreaterThan(0)
  })
})
