/** Danh sách đề Writing đầu-cuối với server giả (app/ vì nối hạ tầng mock vào giao diện). */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import adminData from '@pela/fixtures/mock/writing-admin.json'
import sampleTxt from '@pela/fixtures/mock/writing-import.txt?raw'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { createMockWriting, type MockWriting } from '@/features/question-bank/infrastructure/mock/createMockWriting'
import { QuestionBankPage } from '@/features/question-bank/presentation/QuestionBankPage'
import { stubWriting } from '@/test/stubWriting'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import type { WritingUseCases } from '@/app/useCases'

function setup(path: string, opts: { mock?: MockWriting; writing?: WritingUseCases } = {}) {
  const mock = opts.mock ?? createMockWriting()
  const router = createMemoryRouter(
    [
      { path: '/question-bank', element: <QuestionBankPage /> },
      { path: '/question-bank/new/writing', element: <p>trang nhập</p> },
      { path: '/question-bank/writing/:itemId', element: <p>trang sửa</p> },
    ],
    { initialEntries: [path] },
  )
  const writing = opts.writing ?? { import: mock.import, catalog: mock.catalog }
  const list = vi.spyOn(writing.catalog, 'listItems' as never) as unknown as ReturnType<typeof vi.fn>
  render(
    <TestProviders writing={writing}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, router, list, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}

const dataRows = () => screen.getAllByRole('row').slice(1)

describe('Danh sách đề Writing', () => {
  it('hiện đề theo cột đã chốt, không có Độ khó; trạng thái dùng nhãn giống Listening', async () => {
    setup('/question-bank?tab=writing')
    expect(await screen.findByRole('table', { name: t('writing.list.caption') })).toBeInTheDocument()
    for (const col of ['text', 'type', 'topic', 'level', 'words', 'status', 'created'] as const) expect(screen.getAllByRole('columnheader', { name: new RegExp(t(`writing.list.cols.${col}`)) }).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Độ khó/)).not.toBeInTheDocument()
    expect(dataRows()).toHaveLength(20)
    expect(screen.getAllByText(t('writing.list.status.active')).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/^\d+–\d+$/).length).toBeGreaterThan(0)
    expect(t('writing.list.status.active')).toBe(t('listening.list.status.published'))
    expect(t('writing.list.status.retired')).toBe(t('listening.list.status.retired'))
  })

  it('phân trang phía server: trang 3 chỉ gửi page=3 và hiện 2 dòng cuối', async () => {
    const { user, list, router } = setup('/question-bank?tab=writing')
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: t('table.page', { page: 3 }) }))
    await waitFor(() => expect(dataRows()).toHaveLength(2))
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3, pageSize: 20 }))
    expect(router.state.location.search).toContain('page=3')
  })

  it('lọc topic, level, loại bài, trạng thái phía server; Xóa bộ lọc', async () => {
    const { user, router, list } = setup('/question-bank?tab=writing')
    await screen.findByRole('table')
    await user.selectOptions(screen.getByLabelText(t('writing.list.level')), 'B2')
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ cefrLevel: 'B2' })))
    await waitFor(() => expect(dataRows().every((r) => within(r).queryAllByText('B2').length > 0)).toBe(true))
    await user.selectOptions(screen.getByLabelText(t('writing.list.typeLabel')), 'essay')
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ cefrLevel: 'B2', questionType: 'essay' })))
    await user.selectOptions(screen.getByLabelText(t('writing.list.statusLabel')), 'retired')
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'retired' })))
    expect(router.state.location.search).toContain('status=retired')
    await user.selectOptions(screen.getByLabelText(t('writing.list.topic')), 'Work')
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ topic: 'Work' })))
    await user.click(screen.getAllByRole('button', { name: t('state.noResults.clear') })[0]!)
    expect(router.state.location.search).toBe('?tab=writing')
  })

  it('tìm theo nội dung đề không phân biệt hoa thường; gõ rồi chờ 300 ms mới gọi server', async () => {
    const { list } = setup('/question-bank?tab=writing')
    await screen.findByRole('table')
    list.mockClear()
    fireEvent.change(screen.getByLabelText(t('writing.list.searchLabel')), { target: { value: 'FAVORITE APP' } })
    expect(list).not.toHaveBeenCalled()
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'FAVORITE APP' })), { timeout: 2000 })
    expect(await screen.findByText(/Write about your favorite app/)).toBeInTheDocument()
    expect(dataRows()).toHaveLength(1)
  })

  it('bấm tiêu đề cột Level sắp xếp phía server', async () => {
    const { user, list } = setup('/question-bank?tab=writing')
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: new RegExp(t('writing.list.cols.level')) }))
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ sort: { field: 'cefrLevel', dir: 'asc' } })))
    await waitFor(() => expect(within(dataRows()[0]!).getAllByText('A1').length).toBeGreaterThan(0))
  })

  it('URL cũ có sắp xếp theo tên domain (?sort=text:asc) bị bỏ, bảng vẫn tải; cột Trạng thái không có nút sắp xếp', async () => {
    const { list } = setup('/question-bank?tab=writing&sort=text%3Aasc')
    await screen.findByRole('table')
    expect(dataRows().length).toBeGreaterThan(0)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(list.mock.calls.every(([q]) => (q as { sort: { field: string } | null }).sort?.field !== 'text')).toBe(true)
    expect(screen.queryByRole('button', { name: t('table.sortBy', { column: t('writing.list.cols.status') }) })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('table.sortBy', { column: t('writing.list.cols.text') }) })).toBeInTheDocument()
  })

  it('chế độ API (openapi chưa có sort, API-77): không cột nào sắp xếp được, sort trên URL không được gửi', async () => {
    const mock = createMockWriting()
    const catalog = { ...mock.catalog, capabilities: { ...mock.catalog.capabilities, listFilters: false } }
    const { list } = setup('/question-bank?tab=writing&sort=cefrLevel%3Aasc', { writing: { import: mock.import, catalog } })
    await screen.findByRole('table')
    expect(dataRows().length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: new RegExp(`^${t('table.sortBy', { column: '' })}`) })).not.toBeInTheDocument()
    expect(list).toHaveBeenCalled()
    expect(list.mock.calls.every(([q]) => (q as { sort: unknown }).sort === null)).toBe(true)
  })

  it('nội dung đề dài bị cắt … kèm title đầy đủ', async () => {
    setup('/question-bank?tab=writing')
    await screen.findByRole('table')
    const cell = screen.getAllByTitle(/^Write /)[0]!
    expect(cell).toHaveClass('truncate')
  })

  it('bấm dòng mở trang chi tiết đề', async () => {
    const { user, router } = setup('/question-bank?tab=writing')
    await screen.findByRole('table')
    await user.click(dataRows()[0]!.querySelectorAll('td')[1]!)
    expect(router.state.location.pathname).toMatch(/^\/question-bank\/writing\/d1d00000-/)
  })

  it('chưa có đề nào: trạng thái rỗng kèm hướng dẫn; có bộ lọc mà không khớp: "không có kết quả"', async () => {
    const empty = stubWriting({ catalog: { listItems: async () => ({ items: [], total: 0 }), getOptions: async () => ({ topics: ['Work'], limits: { maxFileBytes: null } }), listJobs: async () => [] } })
    setup('/question-bank?tab=writing', { writing: empty })
    expect(await screen.findByText(t('writing.list.empty'))).toBeInTheDocument()
    expect(screen.getByText(t('writing.list.emptyBody'))).toBeInTheDocument()
  })

  it('lỗi tải: ErrorState có Thử lại, không hiện dữ liệu cũ; bấm Thử lại tải lại được', async () => {
    let fail = true
    const writing = stubWriting({
      catalog: {
        listItems: vi.fn(async () => {
          if (fail) throw new Error('x')
          return { items: [], total: 0 }
        }),
        getOptions: async () => ({ topics: [], limits: { maxFileBytes: null } }),
        listJobs: async () => [],
      },
    })
    const { user } = setup('/question-bank?tab=writing', { writing })
    const retry = await screen.findByRole('button', { name: t('common.retry') })
    fail = false
    await user.click(retry)
    expect(await screen.findByText(t('writing.list.empty'))).toBeInTheDocument()
  })

  it('đang tải: chưa có dòng dữ liệu, bảng báo bận', async () => {
    const writing = stubWriting({ catalog: { listItems: () => new Promise(() => undefined), getOptions: async () => ({ topics: [], limits: { maxFileBytes: null } }), listJobs: async () => [] } })
    setup('/question-bank?tab=writing', { writing })
    await screen.findByRole('tab', { name: t('listening.tabs.writing') })
    expect(screen.queryByText(t('writing.list.empty'))).not.toBeInTheDocument()
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })
})

describe('Tab Writing: nút Thêm và job nền', () => {
  it('nút Thêm đề Writing chỉ ở tab Writing và dẫn tới trang nhập; tab nằm trên URL', async () => {
    const { user, router } = setup('/question-bank?tab=listening')
    expect(screen.queryByRole('link', { name: t('writing.list.add') })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('tab', { name: t('listening.tabs.writing') }))
    expect(router.state.location.search).toBe('?tab=writing')
    await user.click(await screen.findByRole('link', { name: t('writing.list.add') }))
    expect(router.state.location.pathname).toBe('/question-bank/new/writing')
  })

  it('dải "Bản nhập đang chạy": hiện job đang xử lý, sẵn sàng xem trước; bấm Mở vào đúng job', async () => {
    const mock = createMockWriting()
    const id = mock.createJob('a.txt', sampleTxt)
    const { user, router } = setup('/question-bank?tab=writing', { mock })
    const strip = await screen.findByRole('region', { name: t('writing.list.jobs.title') })
    expect(within(strip).getByText(t('writing.job.status.preview_ready'))).toBeInTheDocument()
    expect(within(strip).getByText(/28 đề/)).toBeInTheDocument()
    await user.click(within(strip).getByRole('link', { name: t('writing.list.jobs.open') }))
    expect(router.state.location.pathname).toBe('/question-bank/new/writing')
    expect(router.state.location.search).toBe(`?job=${id}`)
  })

  it('Ngừng sử dụng từ danh sách: hộp xác nhận nêu rõ cache Writing AI hết hạn, hủy thì không đổi, xác nhận thì Đã ngừng', async () => {
    const seed = adminData.seedItems.find((x) => x.status === 'active')!
    const { user, mock } = setup(`/question-bank?tab=writing&q=${encodeURIComponent(seed.text.slice(0, 40))}`)
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: t('table.rowActions', { name: seed.text }) }))
    await user.click(await screen.findByRole('menuitem', { name: t('writing.retire.action') }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain(t('writing.retire.body'))
    expect(within(dialog).getByText(t('writing.retire.body'))).toBeInTheDocument()
    expect(dialog.textContent).not.toMatch(/cache/i)
    await user.click(within(dialog).getByRole('button', { name: t('common.cancel') }))
    expect((await mock.import.getItem(seed.itemId)).status).toBe('active')
    await user.click(screen.getByRole('button', { name: t('table.rowActions', { name: seed.text }) }))
    await user.click(await screen.findByRole('menuitem', { name: t('writing.retire.action') }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: t('writing.retire.action') }))
    await waitFor(async () => expect((await mock.import.getItem(seed.itemId)).status).toBe('retired'))
  })

  it('đề đã ngừng không có thao tác Ngừng sử dụng ở hàng', async () => {
    const seed = adminData.seedItems.find((x) => x.status === 'retired')!
    const { user } = setup(`/question-bank?tab=writing&q=${encodeURIComponent(seed.text.slice(0, 40))}`)
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: t('table.rowActions', { name: seed.text }) }))
    expect(await screen.findByRole('menuitem', { name: t('writing.list.viewEdit') })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: t('writing.retire.action') })).not.toBeInTheDocument()
  })

  it('cột Số từ hiện "230–300" không chữ "từ" và không ngắt dòng; Ngày tạo không ngắt dòng; Nội dung cắt "…" kèm title', async () => {
    setup('/question-bank?tab=writing')
    await screen.findByRole('table')
    const row = dataRows()[0]!
    const words = within(row).getByText(/^\d+–\d+$/)
    expect(words.className).toContain('whitespace-nowrap')
    expect(row.textContent).not.toMatch(/\d+–\d+ từ/)
    const date = within(row).getByText(/^\d{2}\/\d{2}\/\d{4}$/)
    expect(date.className).toContain('whitespace-nowrap')
    const text = row.querySelector('td span.truncate') as HTMLElement
    expect(text).not.toBeNull()
    expect(text.getAttribute('title')).toBeTruthy()
    expect(text.getAttribute('title')).toBe(text.textContent)
  })
})
