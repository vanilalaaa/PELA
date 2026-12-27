import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLearnersUseCases } from '@/features/learners/application/learnersUseCases'
import { createMockLearners, type MockLearners } from '@/features/learners/infrastructure/mock/createMockLearners'
import { seedId } from '@/features/learners/infrastructure/mock/mockLearnersStore'
import { LearnersPage } from '@/features/learners/presentation/LearnersPage'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'

const { notify } = vi.hoisted(() => ({ notify: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/core/ui/notify', () => ({ notify }))

/** Danh sách Tài khoản người học đầu-cuối với server giả (app/ vì nối hạ tầng mock vào giao diện). Hôm nay = 03/12/2026. */
const NOW = Date.parse('2026-12-03T05:00:00Z')

function setup(path = '/learners', opts: { mock?: MockLearners } = {}) {
  const mock = opts.mock ?? createMockLearners()
  const router = createMemoryRouter(
    [
      { path: '/learners', element: <LearnersPage /> },
      { path: '/learners/:userId', element: <p>trang chi tiết</p> },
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
const rowOf = (name: string) => screen.getByText(name).closest('tr')!
const dataRows = () => screen.getAllByRole('row').slice(1)

describe('Danh sách Tài khoản người học', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: NOW }))
  afterEach(() => vi.useRealTimers())

  it('đủ cột đã chốt, 20 dòng đầu của 48, không có nút tạo tài khoản', async () => {
    setup()
    expect(await screen.findByRole('table', { name: t('learners.list.caption') })).toBeInTheDocument()
    for (const col of ['name', 'email', 'registered', 'level', 'lessons', 'status'] as const) {
      expect(screen.getAllByRole('columnheader', { name: new RegExp(t(`learners.list.cols.${col}`)) }).length).toBeGreaterThan(0)
    }
    expect(dataRows()).toHaveLength(20)
    expect(screen.getByText(t('table.range', { from: 1, to: 20, total: 48 }))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /thêm|tạo/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /thêm|tạo/i })).not.toBeInTheDocument()
  })

  it('trạng thái: Đang hoạt động; Đang bị đình chỉ kèm "Đến dd/mm/yyyy" hoặc "Vĩnh viễn"; Chờ xóa kèm ngày xóa vĩnh viễn', async () => {
    const { user } = setup('/learners?pageSize=50')
    await screen.findByRole('table')
    expect(within(rowOf('Hoa Demo')).getByText('Đang hoạt động')).toBeInTheDocument()
    const khoa = rowOf('Khoa Demo')
    expect(within(khoa).getByText('Đang bị đình chỉ')).toBeInTheDocument()
    expect(within(khoa).getByText('Đến 09/12/2026')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText(t('learners.list.statusLabel')), 'suspended')
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByText('Đang bị đình chỉ')).toHaveLength(6))
    expect(screen.getAllByText('Vĩnh viễn')).toHaveLength(1)

    await user.selectOptions(screen.getByLabelText(t('learners.list.statusLabel')), 'pending_deletion')
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByText('Chờ xóa').length).toBeGreaterThan(0))
    const rows = dataRows()
    expect(rows).toHaveLength(2)
    for (const r of rows) expect(within(r).getByText(/^Xóa vĩnh viễn ngày \d{2}\/\d{2}\/\d{4}$/)).toBeInTheDocument()
  })

  it('dòng Chờ xóa không có menu thao tác; dòng khác có', async () => {
    const { user } = setup('/learners?status=pending_deletion')
    await screen.findByRole('table')
    expect(screen.queryByRole('button', { name: /^Thao tác cho/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('state.noResults.clear') }))
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Thao tác cho/ }).length).toBeGreaterThan(0))
  })

  it('tìm theo tên hoặc email, không phân biệt dấu; không có kết quả thì hiện Xóa bộ lọc', async () => {
    const { router } = setup()
    await screen.findByRole('table')
    fireEvent.change(screen.getByLabelText(t('learners.list.searchLabel')), { target: { value: 'nguyen' } })
    await waitFor(() => expect(router.state.location.search).toBe('?q=nguyen'), { timeout: 2000 })
    await waitFor(() => {
      expect(dataRows().length).toBeGreaterThan(0)
      for (const r of dataRows()) expect(r).toHaveTextContent('Nguyễn')
    })
    fireEvent.change(screen.getByLabelText(t('learners.list.searchLabel')), { target: { value: 'khong-co-ai' } })
    expect(await screen.findByText(t('state.noResults.title'), {}, { timeout: 2000 })).toBeInTheDocument()
  })

  it('lọc cấp độ; sắp xếp theo Họ tên đưa lên URL', async () => {
    const { user, router } = setup()
    await screen.findByRole('table')
    await user.selectOptions(screen.getByLabelText(t('learners.list.level')), 'B1')
    expect(router.state.location.search).toBe('?cefrLevel=B1')
    await waitFor(() => expect(dataRows().every((r) => within(r).queryAllByText(t('dashboard.levels.label', { level: 'B1', rank: t('dashboard.levels.rank.B1') })).length > 0)).toBe(true))
    await user.click(screen.getByRole('button', { name: t('table.sortBy', { column: t('learners.list.cols.name') }) }))
    expect(router.state.location.search).toContain('sort=fullName%3Aasc')
  })

  it('cột Bài hoàn thành không có nút sắp xếp (openapi không nhận); URL cũ ?sort=lessonsCompleted bị bỏ, bảng vẫn tải theo mặc định', async () => {
    const mock = createMockLearners()
    const list = vi.spyOn(mock.learners, 'list')
    setup('/learners?sort=lessonsCompleted%3Adesc', { mock })
    await screen.findByRole('table')
    expect(dataRows()).toHaveLength(20)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t('table.sortBy', { column: t('learners.list.cols.lessons') }) })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('table.sortBy', { column: t('learners.list.cols.email') }) })).toBeInTheDocument()
    expect(list.mock.calls.every(([q]) => q.sort === null || q.sort.field !== 'lessonsCompleted')).toBe(true)
    // Mặc định: mới đăng ký lên đầu.
    const newest = (await mock.learners.list({ q: '', status: null, cefrLevel: null, from: null, to: null, sort: null, page: 1, pageSize: 20 })).items[0]!
    expect(within(dataRows()[0]!).getByText(newest.fullName)).toBeInTheDocument()
  })

  it('kỳ Tuần: đặt khoảng ngày 27/11–03/12, nằm trên URL, kết quả khớp server; sửa ngày thì bỏ chọn kỳ; Xóa bộ lọc bỏ cả kỳ', async () => {
    const mock = createMockLearners()
    const { user, router } = setup('/learners', { mock })
    await screen.findByRole('table')
    const expected = (await mock.learners.list({ q: '', status: null, cefrLevel: null, from: '2026-11-27', to: '2026-12-03', sort: null, page: 1, pageSize: 100 })).total
    expect(expected).toBeGreaterThan(0)

    const group = screen.getByRole('group', { name: t('table.period.label') })
    await user.click(within(group).getByRole('button', { name: 'Tuần' }))
    expect(router.state.location.search).toBe('?from=2026-11-27&to=2026-12-03&period=week')
    expect(screen.getByLabelText(t('learners.list.registeredFrom'))).toHaveValue('2026-11-27')
    expect(await screen.findByText(t('table.range', { from: 1, to: Math.min(20, expected), total: expected }))).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(t('learners.list.registeredTo')), { target: { value: '2026-12-02' } })
    expect(router.state.location.search).toBe('?from=2026-11-27&to=2026-12-02')
    expect(within(group).getByRole('button', { name: 'Tuần' })).toHaveAttribute('aria-pressed', 'false')

    await user.click(within(group).getByRole('button', { name: 'Tháng' }))
    expect(router.state.location.search).toContain('period=month')
    await user.click(screen.getByRole('button', { name: t('state.noResults.clear') }))
    expect(router.state.location.search).toBe('')
    expect(within(group).getByRole('button', { name: 'Tháng' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('mở lại liên kết có kỳ: nút kỳ đang được chọn', async () => {
    setup('/learners?from=2026-12-03&to=2026-12-03&period=day')
    await screen.findByRole('table')
    expect(within(screen.getByRole('group', { name: t('table.period.label') })).getByRole('button', { name: 'Ngày' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(dataRows()).toHaveLength(3))
  })

  it('bấm dòng mở chi tiết /learners/:userId', async () => {
    const { user, router } = setup()
    await screen.findByRole('table')
    await user.click(screen.getByText('Hoa Demo'))
    expect(router.state.location.pathname).toBe(`/learners/${seedId(7)}`)
  })

  it('lỗi tải: báo lỗi có Thử lại, không hiện dữ liệu cũ', async () => {
    const mock = createMockLearners()
    const list = vi.spyOn(mock.learners, 'list').mockRejectedValue(new Error('boom'))
    const { user } = setup('/learners', { mock })
    expect(await screen.findByRole('alert')).toHaveTextContent(t('state.error.title'))
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    list.mockRestore()
    await user.click(screen.getByRole('button', { name: t('common.retry') }))
    expect(await screen.findByRole('table')).toBeInTheDocument()
  })

  describe('sao chép email và nhãn bậc (GAP-125)', () => {
    beforeEach(() => {
      notify.success.mockClear()
      notify.error.mockClear()
    })
    /** Gắn sau `setup()`: userEvent.setup() tự thay `navigator.clipboard` bằng bản giả của nó. */
    const stubClipboard = (writeText: (text: string) => Promise<void>) => Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    it('cấp độ chỉ hiện "A1" cho vừa 1366px; "A1 · Tập sự" ở tooltip và cho trình đọc màn hình; chưa xếp thì "Chưa xếp"', async () => {
      const { mock } = setup('/learners?pageSize=50')
      await screen.findByRole('table')
      const all = (await mock.learners.list({ q: '', status: null, cefrLevel: null, from: null, to: null, sort: null, page: 1, pageSize: 50 })).items
      const leveled = all.find((l) => l.cefrLevel)!
      const full = t('dashboard.levels.label', { level: leveled.cefrLevel, rank: t(`dashboard.levels.rank.${leveled.cefrLevel}`) })
      const cell = within(rowOf(leveled.fullName)).getByTestId('level-cell')
      expect(cell).toHaveAttribute('title', full)
      expect(within(cell).getByText(leveled.cefrLevel!)).toHaveAttribute('aria-hidden', 'true')
      expect(within(cell).getByText(full)).toHaveClass('sr-only')
      const none = all.find((l) => !l.cefrLevel)
      if (none) expect(within(rowOf(none.fullName)).getByText(t('learners.list.noLevel'))).toBeInTheDocument()
    })

    it('bấm nút sao chép: chép đúng email, báo "Đã sao chép email.", không mở trang chi tiết', async () => {
      const writeText = vi.fn(async (_text: string) => undefined)
      const { router, mock } = setup()
      stubClipboard(writeText)
      await screen.findByRole('table')
      const first = (await mock.learners.list({ q: '', status: null, cefrLevel: null, from: null, to: null, sort: null, page: 1, pageSize: 20 })).items[0]!
      fireEvent.click(within(rowOf(first.fullName)).getByRole('button', { name: t('learners.list.copyEmail', { email: first.email }) }))
      await waitFor(() => expect(notify.success).toHaveBeenCalledWith(t('learners.list.emailCopied')))
      expect(writeText).toHaveBeenCalledWith(first.email)
      expect(router.state.location.pathname).toBe('/learners')
    })

    it('trình duyệt từ chối sao chép: báo lỗi, không báo đã sao chép', async () => {
      const { mock } = setup()
      stubClipboard(async () => Promise.reject(new Error('denied')))
      await screen.findByRole('table')
      const first = (await mock.learners.list({ q: '', status: null, cefrLevel: null, from: null, to: null, sort: null, page: 1, pageSize: 20 })).items[0]!
      fireEvent.click(within(rowOf(first.fullName)).getByRole('button', { name: t('learners.list.copyEmail', { email: first.email }) }))
      await waitFor(() => expect(notify.error).toHaveBeenCalledWith(t('learners.list.copyFailed')))
      expect(notify.success).not.toHaveBeenCalled()
    })
  })
})
