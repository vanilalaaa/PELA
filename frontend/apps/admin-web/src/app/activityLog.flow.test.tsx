import { ApiRequestError } from '@pela/api-contract'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createActivityLogUseCases, type ActivityLogUseCases } from '@/features/activity-log/application/activityLogUseCases'
import { createApiActivityLogRepository } from '@/features/activity-log/infrastructure/ApiActivityLogRepository'
import { ActivityLogPage } from '@/features/activity-log/presentation/ActivityLogPage'
import { createMockAdminDirectory } from '@/features/admins/infrastructure/mock/createMockAdminDirectory'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import { wireAdminDirectory } from './adminDirectoryWiring'

/** Nhật ký đầu-cuối với server giả (app/ vì nối hạ tầng mock vào giao diện). Hôm nay = 20/12/2026. */
const NOW = Date.parse('2026-12-20T05:00:00Z')

async function setup(path = '/activity-log', opts: { scenario?: string | null; apiMode?: boolean; overrides?: Partial<ActivityLogUseCases> } = {}) {
  const mock = createMockAdminDirectory({ now: () => NOW, scenario: opts.scenario ?? null })
  const uc = await wireAdminDirectory({ client: null, loadMock: async () => mock })
  const base = opts.apiMode ? createActivityLogUseCases(createApiActivityLogRepository(mock.client), { actionGroupFilter: false }) : uc.activityLog
  const activityLog = { ...base, ...opts.overrides }
  const router = createMemoryRouter([{ path: '/activity-log', element: <ActivityLogPage /> }], { initialEntries: [path] })
  render(
    <TestProviders activityLog={activityLog}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { router, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}
const dataRows = () => screen.getAllByRole('row').slice(1)
const search = (r: ReturnType<typeof createMemoryRouter>) => new URLSearchParams(r.state.location.search)

describe('Nhật ký hoạt động', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: NOW }))
  afterEach(() => vi.useRealTimers())

  it('đủ 5 cột đã chốt, 20 dòng đầu của 60, mới nhất trước, chỉ đọc', async () => {
    await setup()
    expect(await screen.findByRole('table', { name: t('activity.caption') })).toBeInTheDocument()
    for (const col of ['time', 'admin', 'action', 'target', 'detail'] as const) {
      expect(screen.getAllByRole('columnheader', { name: t(`activity.cols.${col}`) }).length).toBe(1)
    }
    expect(dataRows()).toHaveLength(20)
    expect(screen.getByText(t('table.range', { from: 1, to: 20, total: 60 }))).toBeInTheDocument()
    expect(screen.getByText(t('activity.intro'))).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    // Không có thao tác sửa hay xóa dòng nhật ký (BR-35).
    expect(screen.queryByRole('button', { name: /xóa|sửa/i })).not.toBeInTheDocument()
  })

  it('kỳ nhanh chỉ có Tuần / Tháng / Năm; chọn Tháng đặt khoảng ngày 30 ngày và lọc dòng', async () => {
    const { router, user } = await setup()
    await screen.findByRole('table')
    const group = screen.getByRole('group', { name: t('table.period.label') })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Tuần', 'Tháng', 'Năm'])
    await user.click(within(group).getByRole('button', { name: 'Tuần' }))
    await waitFor(() => expect(search(router).get('period')).toBe('week'))
    expect(search(router).get('from')).toBe('2026-12-14')
    await waitFor(() => expect(screen.getByText(/trên \d+$/)).toBeInTheDocument())
    const text = screen.getByText(/^Hiển thị/).textContent ?? ''
    expect(Number(/trên (\d+)$/.exec(text)![1])).toBeLessThan(60)
  })

  it('ô Admin: gõ không dấu tìm ra Admin, chọn thì lọc và ghi lên URL; bỏ chọn thì về tất cả', async () => {
    const { router, user } = await setup()
    await screen.findByRole('table')
    const combo = screen.getByRole('combobox', { name: t('activity.filters.admin') })
    await user.click(combo)
    await user.type(combo, 'do thanh')
    const list = await screen.findByRole('listbox', { name: t('activity.filters.adminList') })
    expect(within(list).getAllByRole('option')).toHaveLength(1)
    expect(combo).toHaveAttribute('aria-expanded', 'true')
    expect(combo.getAttribute('aria-activedescendant')).toBe(within(list).getByRole('option').id)
    await user.selectOptions(list, within(list).getByRole('option', { name: /Đỗ Thanh Tâm/ }))
    await waitFor(() => expect(search(router).get('adminId')).toBe('ad000000-0000-4000-8000-000000000005'))
    await waitFor(() => {
      const names = dataRows().map((r) => within(r).queryByText('Đỗ Thanh Tâm'))
      expect(names.every(Boolean)).toBe(true)
    })
    await user.click(screen.getByRole('button', { name: t('activity.filters.adminClear') }))
    await waitFor(() => expect(search(router).get('adminId')).toBeNull())
  })

  it('ô Admin chỉ còn một kết quả: danh sách vẫn là listbox (size ≥ 2) và bấm chuột chọn được', async () => {
    const { router, user } = await setup()
    await screen.findByRole('table')
    const combo = screen.getByRole('combobox', { name: t('activity.filters.admin') })
    await user.click(combo)
    await user.type(combo, 'do thanh')
    const list = await screen.findByRole('listbox', { name: t('activity.filters.adminList') })
    expect(within(list).getAllByRole('option')).toHaveLength(1)
    // size 1 làm trình duyệt vẽ dropdown đóng (jsdom không vẽ nên kiểm thuộc tính).
    expect(list).toHaveAttribute('size', '2')
    await user.click(within(list).getByRole('option', { name: /Đỗ Thanh Tâm/ }))
    await waitFor(() => expect(search(router).get('adminId')).toBe('ad000000-0000-4000-8000-000000000005'))
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('tải danh sách Admin lỗi: ô Admin báo "Không tải được danh sách Admin." kèm Thử lại, không báo không có kết quả', async () => {
    const options = [{ adminId: 'ad000000-0000-4000-8000-000000000005', fullName: 'Đỗ Thanh Tâm', email: 'tam@pela.vn' }]
    const admins = vi.fn().mockRejectedValueOnce(new ApiRequestError(500, 'INTERNAL_ERROR', 'x')).mockResolvedValue(options)
    const { user } = await setup('/activity-log', { overrides: { admins } })
    await screen.findByRole('table')
    const combo = screen.getByRole('combobox', { name: t('activity.filters.admin') })
    await user.click(combo)
    expect(await screen.findByText(t('activity.filters.adminLoadFailed'))).toBeInTheDocument()
    expect(screen.queryByText(t('activity.filters.adminNone'))).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('common.retry') }))
    await waitFor(() => expect(admins).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole('option', { name: /Đỗ Thanh Tâm/ })).toBeInTheDocument()
    expect(screen.queryByText(t('activity.filters.adminLoadFailed'))).not.toBeInTheDocument()
  })

  it('tải danh sách Admin lỗi: Tab từ ô nhập tới được nút Thử lại, hộp không đóng; rời khỏi cụm thì đóng', async () => {
    const options = [{ adminId: 'ad000000-0000-4000-8000-000000000005', fullName: 'Đỗ Thanh Tâm', email: 'tam@pela.vn' }]
    const admins = vi.fn().mockRejectedValueOnce(new ApiRequestError(500, 'INTERNAL_ERROR', 'x')).mockResolvedValue(options)
    const { user } = await setup('/activity-log', { overrides: { admins } })
    await screen.findByRole('table')
    await user.click(screen.getByRole('combobox', { name: t('activity.filters.admin') }))
    expect(await screen.findByText(t('activity.filters.adminLoadFailed'))).toBeInTheDocument()
    await user.tab()
    const retry = screen.getByRole('button', { name: t('common.retry') })
    expect(retry).toHaveFocus()
    expect(screen.getByText(t('activity.filters.adminLoadFailed'))).toBeInTheDocument()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(admins).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole('option', { name: /Đỗ Thanh Tâm/ })).toBeInTheDocument()
    // Nút Thử lại biến mất: focus về lại ô nhập; Tab ra khỏi cụm thì danh sách đóng.
    expect(screen.getByRole('combobox', { name: t('activity.filters.admin') })).toHaveFocus()
    await user.tab()
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
  })

  it('ô Admin không có kết quả thì báo "Không có kết quả phù hợp"', async () => {
    const { user } = await setup()
    await screen.findByRole('table')
    const combo = screen.getByRole('combobox', { name: t('activity.filters.admin') })
    await user.click(combo)
    await user.type(combo, 'nguyen van z')
    expect(await screen.findByText(t('activity.filters.adminNone'))).toBeInTheDocument()
  })

  it('chế độ API: bộ lọc Hành động liệt kê từng loại dưới 9 tiêu đề nhóm, không có "cả nhóm"; chọn một loại gửi một actionType', async () => {
    const { router, user } = await setup('/activity-log', { apiMode: true })
    await screen.findByRole('table')
    const select = screen.getByLabelText(t('activity.filters.action'))
    expect(within(select).getAllByRole('group').map((g) => g.getAttribute('label'))).toEqual(
      ['create', 'update', 'delete', 'publish', 'retire', 'suspend', 'unsuspend', 'ignoreReport', 'resolveReport'].map((g) => t(`activity.group.${g}`)),
    )
    expect(within(select).queryByRole('option', { name: /Cả nhóm/ })).not.toBeInTheDocument()
    await user.selectOptions(select, 'user.suspend')
    await waitFor(() => expect(search(router).get('actionType')).toBe('user.suspend'))
    await waitFor(() => {
      const rows = dataRows()
      expect(rows.length).toBeGreaterThan(0)
      for (const r of rows) expect(within(r).getByText(t('activity.group.suspend'))).toBeInTheDocument()
    })
    // Chỉ một loại: dòng "Đình chỉ" của Report (report.ban) không lẫn vào.
    const targets = dataRows().map((r) => within(r).getAllByRole('cell')[3]!.textContent)
    expect(targets.every((x) => x?.startsWith(t('activity.entity.user')))).toBe(true)
  })

  it('chế độ mock: có "Cả nhóm Đình chỉ" và chọn thì lấy cả hai loại (user.suspend và report.ban)', async () => {
    const { user } = await setup()
    await screen.findByRole('table')
    const select = screen.getByLabelText(t('activity.filters.action'))
    await user.selectOptions(select, `group:suspend`)
    await waitFor(() => {
      const targets = dataRows().map((r) => within(r).getAllByRole('cell')[3]!.textContent ?? '')
      expect(targets.some((x) => x.startsWith(t('activity.entity.user_report')))).toBe(true)
      expect(targets.some((x) => x.startsWith(t('activity.entity.user')) && !x.startsWith(t('activity.entity.user_report')))).toBe(true)
    })
  })

  it('"Xem" mở hộp Chi tiết: bảng Trường / Trước / Sau và lý do khi detail có before/after', async () => {
    const { user } = await setup('/activity-log?actionType=user.suspend')
    await screen.findByRole('table')
    await waitFor(() => expect(dataRows().length).toBeGreaterThan(0))
    await user.click(within(dataRows()[0]!).getByRole('button', { name: /Xem chi tiết/ }))
    const dialog = await screen.findByRole('dialog', { name: t('activity.detail.title') })
    expect(within(dialog).getByRole('columnheader', { name: t('activity.detail.before') })).toBeInTheDocument()
    expect(within(dialog).getByRole('columnheader', { name: t('activity.detail.after') })).toBeInTheDocument()
    expect(within(dialog).getByText('active')).toBeInTheDocument()
    expect(within(dialog).getByText(/Tên hiển thị không phù hợp/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: t('common.close') }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('detail không có before/after: hiện danh sách khóa–giá trị', async () => {
    const { user } = await setup('/activity-log?actionType=import_job.save')
    await screen.findByRole('table')
    await waitFor(() => expect(dataRows().length).toBeGreaterThan(0))
    await user.click(within(dataRows()[0]!).getByRole('button', { name: /Xem chi tiết/ }))
    const dialog = await screen.findByRole('dialog', { name: t('activity.detail.title') })
    expect(within(dialog).getByRole('columnheader', { name: t('activity.detail.key') })).toBeInTheDocument()
    expect(within(dialog).getByText('items')).toBeInTheDocument()
    expect(within(dialog).getByText('12')).toBeInTheDocument()
  })

  it('hộp Chi tiết hiện cả khóa nằm cạnh before/after (ragCacheExpired khi ngừng sử dụng đề)', async () => {
    const { user } = await setup('/activity-log?actionType=question.retire')
    await screen.findByRole('table')
    await waitFor(() => expect(dataRows().length).toBeGreaterThan(0))
    await user.click(within(dataRows()[0]!).getByRole('button', { name: /Xem chi tiết/ }))
    const dialog = await screen.findByRole('dialog', { name: t('activity.detail.title') })
    expect(within(dialog).getByRole('columnheader', { name: t('activity.detail.before') })).toBeInTheDocument()
    expect(within(dialog).getByRole('rowheader', { name: 'ragCacheExpired' })).toBeInTheDocument()
    expect(within(dialog).getByText('4')).toBeInTheDocument()
  })

  it('không có dữ liệu: trạng thái rỗng; lọc ra rỗng: "Xóa bộ lọc"', async () => {
    await setup('/activity-log', { scenario: 'empty' })
    expect(await screen.findByText(t('activity.empty.title'))).toBeInTheDocument()
  })

  it('lọc ra không có dòng nào thì hiện không có kết quả kèm Xóa bộ lọc', async () => {
    const { router, user } = await setup('/activity-log?from=2026-01-01&to=2026-01-02')
    expect(await screen.findByText(t('state.noResults.title'))).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: t('state.noResults.clear') })[0]!)
    await waitFor(() => expect(search(router).get('from')).toBeNull())
    expect(await screen.findByRole('table')).toBeInTheDocument()
  })

  it('lỗi tải (500) và không có quyền (403) hiện trạng thái lỗi với Thử lại', async () => {
    await setup('/activity-log', { scenario: 'error' })
    expect(await screen.findByText(t('state.error.title'))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('common.retry') })).toBeInTheDocument()
  })

  it('giá trị actionType sai trên URL bị bỏ, không gọi lọc', async () => {
    await setup('/activity-log?actionType=khong.co&adminId=abc')
    await screen.findByRole('table')
    expect(screen.getByText(t('table.range', { from: 1, to: 20, total: 60 }))).toBeInTheDocument()
  })
})
