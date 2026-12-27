/** Luồng nhập Writing đầu-cuối (trang + hook + mock server giả). Đặt ở app/ vì nối hạ tầng mock vào giao diện. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import adminData from '@pela/fixtures/mock/writing-admin.json'
import sampleTxt from '@pela/fixtures/mock/writing-import.txt?raw'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { TestProviders } from '@/test/TestProviders'
import { stubWriting } from '@/test/stubWriting'
import { vi as t } from '@/test/viText'
import { createMockWriting, type MockWriting } from '@/features/question-bank/infrastructure/mock/createMockWriting'
import { WritingImportPage } from '@/features/question-bank/presentation/WritingImportPage'
import { WritingManualPage } from '@/features/question-bank/presentation/WritingManualPage'

function setup(opts: { path?: string; mock?: MockWriting; manualEntry?: boolean } = {}) {
  const mock = opts.mock ?? createMockWriting()
  const catalog = opts.manualEntry === false ? { ...mock.catalog, capabilities: { ...mock.catalog.capabilities, manualEntry: false } } : mock.catalog
  const router = createMemoryRouter(
    [
      { path: '/new', element: <WritingImportPage /> },
      { path: '/question-bank/new/writing/manual', element: <WritingManualPage /> },
      { path: '/question-bank', element: <p>trang danh sách</p> },
    ],
    { initialEntries: [opts.path ?? '/new'] },
  )
  const { container } = render(
    <TestProviders writing={{ import: mock.import, catalog }}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, router, container, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}

const fileInput = (c: HTMLElement) => c.querySelector('input[type=file]') as HTMLInputElement

describe('Writing: bước tải tệp', () => {
  it('chỉ chấp nhận .docx, .txt, .pdf; gợi ý nêu đúng đuôi và dung lượng từ API-30', async () => {
    const { container } = setup()
    expect(await screen.findByText(/Nhận tệp \.docx, \.txt, \.pdf, tối đa 5 MB/)).toBeInTheDocument()
    expect(fileInput(container)).toHaveAttribute('accept', '.docx,.txt,.pdf')
    expect(screen.queryByRole('button', { name: t('listening.upload.template') })).not.toBeInTheDocument()
  })

  it('tải tệp .txt: job chạy nền rồi vào bản xem trước với số đề đã tách; địa chỉ giữ ?job=', async () => {
    const { container, router, user } = setup()
    await user.upload(fileInput(container), new File([sampleTxt], 'Writing-Prompts-A1.txt', { type: 'text/plain' }))
    expect(await screen.findByText(t('writing.card.heading', { n: 28 }), undefined, { timeout: 4000 })).toBeInTheDocument()
    expect(router.state.location.search).toMatch(/^\?job=/)
  })

  it('đuôi không hỗ trợ (.doc) bị chặn ở client, không gọi server', async () => {
    const { container, mock } = setup()
    const upload = vi.spyOn(mock.import, 'uploadImport')
    await screen.findByText(/Nhận tệp/)
    // input gốc có accept nhưng kéo thả vẫn cần kiểm lại: bỏ qua accept khi upload
    const user = userEvent.setup({ applyAccept: false, pointerEventsCheck: 0 })
    await user.upload(fileInput(container), new File(['x'], 'de.doc'))
    expect(await screen.findByText(t('writing.errors.unsupportedType', { formats: '.docx, .txt, .pdf' }))).toBeInTheDocument()
    expect(upload).not.toHaveBeenCalled()
  })

  it('tệp vượt dung lượng bị chặn ở client; tệp rỗng báo lỗi', async () => {
    const { container } = setup()
    await screen.findByText(/Nhận tệp/)
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    await user.upload(fileInput(container), new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.txt'))
    expect(await screen.findByText(t('writing.errors.fileTooLarge', { maxMb: 5 }))).toBeInTheDocument()
    await user.upload(fileInput(container), new File([''], 'empty.txt'))
    expect(await screen.findByText(t('writing.errors.fileEmpty'))).toBeInTheDocument()
  })

  it('lỗi từ server khi tải lên (mất mạng) hiện dưới vùng thả, giữ nguyên bước tải', async () => {
    const { container, mock, user } = setup()
    vi.spyOn(mock.import, 'uploadImport').mockRejectedValue(Object.assign(new Error('x'), { status: 0 }))
    await user.upload(fileInput(container), new File(['x'], 'a.txt'))
    expect(await screen.findByText(t('writing.errors.unknown'))).toBeInTheDocument()
  })
})

describe('Writing: job nền', () => {
  it('đang xử lý hiện trạng thái chờ và cho rời trang', async () => {
    const mock = createMockWriting({ jobQueuedMs: 60_000 })
    const id = mock.createJob('a.txt', sampleTxt)
    setup({ mock, path: `/new?job=${id}` })
    expect(await screen.findByText(t('writing.job.queued'))).toBeInTheDocument()
    expect(screen.getByText(t('writing.job.leaveNote'))).toBeInTheDocument()
  })

  it('job lỗi: Thử lại chạy lại cả job rồi vào bản xem trước; có Nhập thủ công khi mock', async () => {
    const mock = createMockWriting()
    const id = mock.createJob('extractfail.txt', sampleTxt)
    const { user } = setup({ mock, path: `/new?job=${id}` })
    expect(await screen.findByText(t('writing.job.failedTitle'))).toBeInTheDocument()
    expect(screen.getByText(t('writing.job.failedCode.EXTRACTION_FAILED'))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: t('writing.job.manual') })).toHaveAttribute('href', '/question-bank/new/writing/manual')
    await user.click(screen.getByRole('button', { name: t('writing.job.retry') }))
    expect(await screen.findByText(t('writing.card.heading', { n: 28 }), undefined, { timeout: 4000 })).toBeInTheDocument()
  })

  it('job lỗi khi chạy API (không có nhập thủ công): chỉ Thử lại và Chọn lại tệp', async () => {
    const mock = createMockWriting()
    const id = mock.createJob('extractfail.txt', sampleTxt)
    setup({ mock, path: `/new?job=${id}`, manualEntry: false })
    await screen.findByText(t('writing.job.failedTitle'))
    expect(screen.queryByRole('link', { name: t('writing.job.manual') })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('writing.job.chooseAgain') })).toBeInTheDocument()
  })

  it('hủy nhập qua hộp xác nhận; job đã hủy chỉ xem và có thể chọn lại tệp', async () => {
    const mock = createMockWriting()
    const id = mock.createJob('a.txt', sampleTxt)
    const { user } = setup({ mock, path: `/new?job=${id}` })
    await screen.findByText(t('writing.card.heading', { n: 28 }))
    await user.click(screen.getByRole('button', { name: t('writing.job.cancelAction') }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(t('writing.job.cancelBody'))).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: t('writing.job.cancelConfirm') }))
    expect(await screen.findByText(t('writing.job.cancelledNote'))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t('writing.job.cancelAction') })).not.toBeInTheDocument()
  })

  it('không tải được job: ErrorState có nút Thử lại', async () => {
    const writing = stubWriting({ import: { getImport: vi.fn().mockRejectedValue(Object.assign(new Error('x'), { status: 0 })) } })
    const router = createMemoryRouter([{ path: '/new', element: <WritingImportPage /> }], { initialEntries: ['/new?job=x'] })
    render(
      <TestProviders writing={writing}>
        <RouterProvider router={router} />
      </TestProviders>,
    )
    expect(await screen.findByText(t('writing.job.loadFailed'))).toBeInTheDocument()
  })
})

describe('Writing: nhập thủ công', () => {
  const type = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
    const box = screen.getByLabelText(label)
    await user.clear(box)
    await user.type(box, text)
  }

  it('bấm lưu khi còn trống: lỗi dưới từng ô, focus vào ô lỗi đầu tiên, không gọi server', async () => {
    const { mock, user } = setup({ path: '/question-bank/new/writing/manual' })
    const create = vi.spyOn(mock.import, 'createItem')
    await screen.findByRole('form')
    await user.click(screen.getByRole('button', { name: t('writing.save.action') }))
    expect(await screen.findByText(t('writing.issues.TEXT_REQUIRED'))).toBeInTheDocument()
    expect(screen.getByText(t('writing.issues.SCORING_NOTE_REQUIRED'))).toBeInTheDocument()
    expect(screen.getByText(t('writing.issues.TOPIC_REQUIRED'))).toBeInTheDocument()
    expect(document.activeElement).toBe(screen.getByLabelText(t('writing.fields.text')))
    expect(create).not.toHaveBeenCalled()
  })

  it('khoảng số từ ngược nhau báo dưới ô số từ tối đa', async () => {
    const { user } = setup({ path: '/question-bank/new/writing/manual' })
    await screen.findByRole('form')
    await type(user, t('writing.fields.minWords'), '80')
    await type(user, t('writing.fields.maxWords'), '40')
    await user.click(screen.getByRole('button', { name: t('writing.save.action') }))
    expect(await screen.findByText(t('writing.issues.WORD_RANGE_INVERTED'))).toBeInTheDocument()
  })

  it('điền đủ rồi lưu: tạo đề active rồi về danh sách', async () => {
    const { mock, user, router } = setup({ path: '/question-bank/new/writing/manual' })
    await screen.findByRole('form')
    await type(user, t('writing.fields.text'), 'Write about your favourite season.')
    await type(user, t('writing.fields.scoringNote'), 'Nêu lý do cụ thể.')
    await user.selectOptions(screen.getByLabelText(t('writing.fields.topic')), 'Travel')
    await user.click(screen.getByRole('button', { name: t('writing.save.action') }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/question-bank'))
    const list = await mock.catalog.listItems({ q: 'favourite season', topic: null, cefrLevel: null, questionType: null, status: null, sort: null, page: 1, pageSize: 20 })
    expect(list.items).toHaveLength(1)
    expect(list.items[0]).toMatchObject({ topic: 'Travel', cefrLevel: 'A1', questionType: 'paragraph', status: 'active' })
  })

  it('đề vừa tạo giống đề có sẵn: lưu xong ở lại trang, báo trùng kèm liên kết tới đề giống và đề vừa tạo', async () => {
    const { mock, user, router } = setup({ path: '/question-bank/new/writing/manual' })
    await screen.findByRole('form')
    const seed = adminData.seedItems[1]!
    fireEvent.change(screen.getByLabelText(t('writing.fields.text')), { target: { value: seed.text } })
    await type(user, t('writing.fields.scoringNote'), 'Ghi chu.')
    await user.selectOptions(screen.getByLabelText(t('writing.fields.topic')), 'Travel')
    await user.click(screen.getByRole('button', { name: t('writing.save.action') }))
    expect(await screen.findByRole('heading', { name: t('writing.manual.createdDuplicateTitle') })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/question-bank/new/writing/manual')
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    const note = screen.getByRole('note')
    expect(within(note).getByRole('link', { name: t('writing.duplicates.open') })).toHaveAttribute('href', `/question-bank/writing/${seed.itemId}`)
    const created = (await mock.catalog.listItems({ q: seed.text.slice(0, 20), topic: null, cefrLevel: null, questionType: null, status: null, sort: null, page: 1, pageSize: 20 })).items.find((i) => i.itemId !== seed.itemId)!
    expect(screen.getByRole('link', { name: t('writing.manual.openCreated') })).toHaveAttribute('href', `/question-bank/writing/${created.itemId}`)
  })

  it('lỗi dịch vụ AI (503): giữ nguyên nội dung đã nhập, báo đúng câu, bấm lại được', async () => {
    const { mock, user } = setup({ path: '/question-bank/new/writing/manual' })
    await screen.findByRole('form')
    await type(user, t('writing.fields.text'), 'EMBEDFAIL prompt text here.')
    await type(user, t('writing.fields.scoringNote'), 'Ghi chú.')
    await user.selectOptions(screen.getByLabelText(t('writing.fields.topic')), 'Work')
    await user.click(screen.getByRole('button', { name: t('writing.save.action') }))
    expect(await screen.findByText(t('writing.errors.embeddingUnavailable'))).toBeInTheDocument()
    expect(screen.getByLabelText(t('writing.fields.text'))).toHaveValue('EMBEDFAIL prompt text here.')
    expect(screen.getByRole('button', { name: t('writing.save.action') })).toBeEnabled()
    expect((await mock.catalog.listItems({ q: 'EMBEDFAIL', topic: null, cefrLevel: null, questionType: null, status: null, sort: null, page: 1, pageSize: 20 })).total).toBe(0)
  })

  it('chạy API (không có API-37): trang Nhập thủ công quay về danh sách, không có form', async () => {
    setup({ path: '/question-bank/new/writing/manual', manualEntry: false })
    expect(await screen.findByText('trang danh sách')).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })
})
