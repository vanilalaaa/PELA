/** Bản xem trước Writing khi Admin khác sửa cùng job, và khi xử lý lại từng thẻ (review PR #47). */
import { ApiRequestError } from '@pela/api-contract'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import sampleTxt from '@pela/fixtures/mock/writing-import.txt?raw'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import { createMockWriting } from '@/features/question-bank/infrastructure/mock/createMockWriting'
import { WritingImportPage } from '@/features/question-bank/presentation/WritingImportPage'
import { AUTOSAVE_MS } from '@/features/question-bank/presentation/useJobDraft'

function setup(name: string, text = sampleTxt) {
  const mock = createMockWriting()
  const jobId = mock.createJob(name, text)
  const patch = vi.spyOn(mock.import, 'patchPreview')
  const router = createMemoryRouter(
    [
      { path: '/new', element: <WritingImportPage /> },
      { path: '/question-bank', element: <div /> },
    ],
    { initialEntries: [`/new?job=${jobId}`] },
  )
  render(
    <TestProviders writing={{ import: mock.import, catalog: mock.catalog }}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, jobId, patch, router, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}

const card = (n: number) => document.getElementById(`writing-card-${n}`)!
const textBox = (n: number) => within(card(n)).getByLabelText(t('writing.fields.text'))
const ready = () => screen.findByText(t('writing.card.heading', { n: 1 }))
const saveButton = () => screen.getByRole('button', { name: t('writing.save.action') })
const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))
const reloadButton = () => screen.queryByRole('button', { name: t('writing.preview.reload') })
/**
 * Cổng do test mở: yêu cầu giả dừng ở `pass()` tới khi test gọi `open()`. Không dùng hẹn giờ để test không phụ thuộc tốc độ
 * máy (máy chậm thì 409 về trước khi test kịp gõ hoặc mở hộp thoại).
 */
function gate() {
  let release!: () => void
  const opened = new Promise<void>((resolve) => (release = resolve))
  const reached = vi.fn()
  return {
    reached,
    pass: async () => {
      reached()
      await opened
    },
    open: () => act(async () => release()),
  }
}
const fromB = 'Admin B rewrote this prompt about a weekend trip with friends.'
/** Admin B sửa thẻ 2 trên server (phiên khác). */
async function editByB(mock: ReturnType<typeof setup>['mock'], jobId: string) {
  const server = await mock.import.getImport(jobId)
  await mock.import.patchPreview(jobId, server.items.map((item, i) => (i === 1 ? { ...item, text: fromB } : item)))
}

describe('409 IMPORT_PREVIEW_CHANGED: Tải lại lấy bản của server', () => {
  it('Admin B sửa thẻ 2 → A Lưu gặp 409 → Tải lại thấy chữ của B → A sửa thẻ 1, PATCH giữ bản của B ở thẻ 2', async () => {
    const { mock, jobId, patch } = setup('Writing-previewchanged.txt')
    await ready()
    const before = (textBox(1) as HTMLTextAreaElement).value

    // Admin B sửa thẻ 2 trên server (phiên khác).
    const server = await mock.import.getImport(jobId)
    const fromB = 'Admin B rewrote this prompt about a weekend trip with friends.'
    await mock.import.patchPreview(jobId, server.items.map((item, i) => (i === 1 ? { ...item, text: fromB } : item)))
    patch.mockClear()
    expect(textBox(1)).toHaveValue(before)

    // A lưu: 409, các thẻ bị khóa tới khi tải lại.
    await waitFor(() => expect(saveButton()).toBeEnabled(), { timeout: 4000 })
    fireEvent.click(saveButton())
    const reload = await screen.findByRole('button', { name: t('writing.preview.reload') })
    expect(textBox(0)).toBeDisabled()
    expect(saveButton()).toBeDisabled()

    fireEvent.click(reload)
    await waitFor(() => expect(textBox(1)).toHaveValue(fromB))
    expect(screen.queryByRole('button', { name: t('writing.preview.reload') })).not.toBeInTheDocument()
    expect(within(card(1)).getByText(t('writing.card.edited'))).toBeInTheDocument()
    expect(within(card(0)).queryByText(t('writing.card.edited'))).not.toBeInTheDocument()

    // A sửa thẻ 1: lần PATCH kế tiếp mang bản của B ở thẻ 2.
    fireEvent.change(textBox(0), { target: { value: 'Admin A edited the first prompt.' } })
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1), { timeout: 3000 })
    const sent = patch.mock.calls[0]![1]
    expect(sent[0]!.text).toBe('Admin A edited the first prompt.')
    expect(sent[1]!.text).toBe(fromB)
    const after = await mock.import.getImport(jobId)
    expect(after.items[1]!.text).toBe(fromB)
  })

  it('409 → Tải lại lỗi mạng: thẻ vẫn khóa, nút Tải lại còn, chữ của A còn → Tải lại thành công: mở khóa, nội dung theo server', async () => {
    const { mock, jobId, patch } = setup('Writing-previewchanged.txt')
    await ready()

    // A sửa thẻ 1 (đã tự lưu), rồi Admin B sửa thẻ 2 trên server.
    const fromA = 'Admin A edited the first prompt before saving.'
    fireEvent.change(textBox(0), { target: { value: fromA } })
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1), { timeout: 3000 })
    const server = await mock.import.getImport(jobId)
    const fromB = 'Admin B rewrote this prompt about a weekend trip with friends.'
    await mock.import.patchPreview(jobId, server.items.map((item, i) => (i === 1 ? { ...item, text: fromB } : item)))

    await waitFor(() => expect(saveButton()).toBeEnabled(), { timeout: 4000 })
    fireEvent.click(saveButton())
    const reload = await screen.findByRole('button', { name: t('writing.preview.reload') })
    expect(textBox(0)).toBeDisabled()

    // Tải lại gặp mất mạng: chỉ báo lỗi, không mở khóa và không xóa chữ đang có trên thẻ.
    const getImport = vi.spyOn(mock.import, 'getImport').mockRejectedValueOnce(new ApiRequestError(0, 'NETWORK', 'offline'))
    fireEvent.click(reload)
    await screen.findByText(t('writing.errors.network'))
    expect(getImport).toHaveBeenCalledTimes(1)
    expect(textBox(0)).toBeDisabled()
    expect(textBox(0)).toHaveValue(fromA)
    expect(saveButton()).toBeDisabled()
    const again = screen.getByRole('button', { name: t('writing.preview.reload') })

    // Tải lại lần hai thành công: thẻ mở khóa, nội dung theo server (thẻ 1 của A đã tự lưu, thẻ 2 của B).
    fireEvent.click(again)
    await waitFor(() => expect(textBox(1)).toHaveValue(fromB))
    expect(textBox(0)).toBeEnabled()
    expect(textBox(0)).toHaveValue(fromA)
    expect(screen.queryByRole('button', { name: t('writing.preview.reload') })).not.toBeInTheDocument()
  })
})

describe('409 trong lúc Admin A đang sửa: không lần tự lưu nào đè bản của Admin B (review PR #50)', () => {
  it('đang lưu thì các thẻ khóa; lưu trả 409 thì không còn PATCH nào, Tải lại thấy bản của B', async () => {
    const { mock, jobId, patch } = setup('Writing-previewchanged.txt')
    await ready()
    await editByB(mock, jobId)
    patch.mockClear()
    const save = mock.import.save.bind(mock.import)
    const slowSave = gate()
    vi.spyOn(mock.import, 'save').mockImplementation(async (id) => {
      await slowSave.pass()
      return save(id)
    })

    await waitFor(() => expect(saveButton()).toBeEnabled(), { timeout: 4000 })
    fireEvent.click(saveButton())
    // Server chưa trả lời: thẻ đã khóa để chữ gõ thêm không bị bỏ qua khi lưu.
    await waitFor(() => expect(slowSave.reached).toHaveBeenCalled())
    expect(reloadButton()).not.toBeInTheDocument()
    expect(textBox(0)).toBeDisabled()
    await slowSave.open()

    const reload = await screen.findByRole('button', { name: t('writing.preview.reload') })
    await wait(AUTOSAVE_MS + 300)
    expect(patch).not.toHaveBeenCalled()
    fireEvent.click(reload)
    await waitFor(() => expect(textBox(1)).toHaveValue(fromB))
  })

  it('Xử lý lại trả 409 khi A đang gõ thẻ khác: không gửi bản nháp cũ, chữ của A còn trên thẻ, rời trang vẫn hỏi', async () => {
    const { mock, jobId, patch, router, user } = setup('Writing-reprocessconflict.txt')
    await ready()
    await editByB(mock, jobId)
    patch.mockClear()
    const checking = gate()
    vi.spyOn(mock.import, 'reprocess').mockImplementation(async () => {
      await checking.pass()
      throw new ApiRequestError(409, 'IMPORT_PREVIEW_CHANGED', 'changed')
    })

    fireEvent.click(within(card(1)).getByRole('button', { name: t('writing.card.reprocessAria', { n: 2 }) }))
    // Đang chờ server kiểm lại thẻ 2 (thẻ 1 vẫn sửa được) thì A gõ vào thẻ 1.
    await waitFor(() => expect(checking.reached).toHaveBeenCalled())
    expect(textBox(0)).toBeEnabled()
    const fromA = 'Admin A typed this while card 2 was being checked.'
    fireEvent.change(textBox(0), { target: { value: fromA } })
    await checking.open()
    await screen.findByRole('button', { name: t('writing.preview.reload') })
    expect(textBox(0)).toBeDisabled()
    expect(textBox(0)).toHaveValue(fromA)

    // Lần tự lưu hẹn 800 ms sau khi gõ không được gửi.
    await wait(AUTOSAVE_MS + 300)
    expect(patch).not.toHaveBeenCalled()
    expect((await mock.import.getImport(jobId)).items[1]!.text).toBe(fromB)

    // Chữ của A chưa lưu: rời trang vẫn hỏi.
    void act(() => void router.navigate('/question-bank'))
    expect(await screen.findByText(t('common.unsaved.description'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('common.unsaved.stay') }))
    expect(router.state.location.pathname).toBe('/new')
  })
})

describe('Hộp thoại Xóa đang mở khi thẻ bị khóa (review PR #50 lần 3)', () => {
  it('Xử lý lại thẻ 2 trả 409 khi hộp thoại Xóa thẻ 1 đang mở: hộp thoại tự đóng, không PATCH nào, bản của B còn trên server', async () => {
    const { mock, jobId, patch } = setup('Writing-deleteconflict.txt')
    await ready()
    await editByB(mock, jobId)
    patch.mockClear()
    const checking = gate()
    vi.spyOn(mock.import, 'reprocess').mockImplementation(async () => {
      await checking.pass()
      throw new ApiRequestError(409, 'IMPORT_PREVIEW_CHANGED', 'changed')
    })
    const firstText = (textBox(0) as HTMLTextAreaElement).value

    fireEvent.click(within(card(1)).getByRole('button', { name: t('writing.card.reprocessAria', { n: 2 }) }))
    await waitFor(() => expect(checking.reached).toHaveBeenCalled())
    // Trong lúc chờ, A mở hộp thoại Xóa thẻ 1.
    fireEvent.click(within(card(0)).getByRole('button', { name: t('writing.card.deleteAria', { n: 1 }) }))
    expect(await screen.findByText(t('writing.card.deleteTitle'))).toBeInTheDocument()
    await checking.open()

    await screen.findByRole('button', { name: t('writing.preview.reload') })
    await waitFor(() => expect(screen.queryByText(t('writing.card.deleteTitle'))).not.toBeInTheDocument())
    await wait(AUTOSAVE_MS + 300)
    expect(patch).not.toHaveBeenCalled()
    expect(textBox(0)).toHaveValue(firstText)
    expect((await mock.import.getImport(jobId)).items[1]!.text).toBe(fromB)
  })
})

describe('Bị khóa đúng lúc flush đang chờ tự lưu (review PR #50, approve)', () => {
  it('Xử lý lại thẻ 2 trả 409 trong lúc tự lưu đang chạy: lần Xử lý lại thẻ 3 đang chờ tự lưu đó không được gửi', async () => {
    const { mock, jobId, patch } = setup('Writing-flushconflict.txt')
    await ready()
    await editByB(mock, jobId)
    expect(card(2)).toBeTruthy()
    const checking = gate()
    const reprocess = vi.spyOn(mock.import, 'reprocess').mockImplementation(async () => {
      await checking.pass()
      throw new ApiRequestError(409, 'IMPORT_PREVIEW_CHANGED', 'changed')
    })
    // Tự lưu dừng ở cổng `flushing` (spy lại trên hàm gốc, không gọi lại chính spy).
    patch.mockRestore()
    const patchPreview = mock.import.patchPreview.bind(mock.import)
    const flushing = gate()
    const slowPatch = vi.spyOn(mock.import, 'patchPreview').mockImplementation(async (...args) => {
      await flushing.pass()
      return patchPreview(...args)
    })

    fireEvent.click(within(card(1)).getByRole('button', { name: t('writing.card.reprocessAria', { n: 2 }) }))
    await waitFor(() => expect(checking.reached).toHaveBeenCalled())
    // Đang xử lý lại thẻ 2: A gõ thẻ 1, tự lưu bắt đầu PATCH (đang chờ).
    fireEvent.change(textBox(0), { target: { value: 'Admin A edited card 1.' } })
    await waitFor(() => expect(flushing.reached).toHaveBeenCalled(), { timeout: AUTOSAVE_MS * 4 })
    // A bấm Xử lý lại thẻ 3: lần này phải chờ PATCH đang chạy (flush).
    fireEvent.click(within(card(2)).getByRole('button', { name: t('writing.card.reprocessAria', { n: 3 }) }))
    // Xử lý lại thẻ 2 trả 409 trong lúc PATCH còn chạy: màn khóa; rồi PATCH xong.
    await checking.open()
    await screen.findByRole('button', { name: t('writing.preview.reload') })
    await flushing.open()

    await wait(AUTOSAVE_MS + 300)
    expect(reprocess).toHaveBeenCalledTimes(1)
    expect(reprocess).toHaveBeenCalledWith(jobId, 1)
    expect(slowPatch).toHaveBeenCalledTimes(1)
    expect(textBox(0)).toBeDisabled()
  })
})

describe('Xử lý lại từng thẻ: cảnh báo cả job cập nhật theo server', () => {
  const THREE = [
    '1. [Travel - email] Write an email to a friend about your last holiday at the beach and what you did there. (~20-40 words)',
    '2. [Travel - email] Write an email to a friend about your last holiday at the beach and what you did. (~20-40 words)',
    '3. [Work - paragraph] Describe a typical morning at your office and the first tasks you usually do. (~20-40 words)',
  ].join('\n')
  const unavailable = () => screen.queryByText(t('writing.warnings.DUPLICATE_CHECK_UNAVAILABLE'))
  const inFile = (n: number) => within(card(n)).queryByText(t('writing.warnings.DUPLICATE_IN_FILE'))
  const reprocess = async (n: number) => {
    fireEvent.click(within(card(n)).getByRole('button', { name: t('writing.card.reprocessAria', { n: n + 1 }) }))
    await waitFor(() => expect(within(card(n)).getByRole('button', { name: t('writing.card.reprocessAria', { n: n + 1 }) })).toBeEnabled())
  }

  it('dupcheckfail: banner còn tới khi thẻ cuối kiểm xong; trùng trong tệp hiện khi cả hai thẻ giống nhau đã được kiểm', async () => {
    setup('Writing-dupcheckfail.txt', THREE)
    await ready()
    expect(unavailable()).toBeInTheDocument()
    expect(inFile(0)).not.toBeInTheDocument()

    await reprocess(0)
    expect(unavailable()).toBeInTheDocument()
    expect(inFile(0)).not.toBeInTheDocument()

    await reprocess(1)
    expect(unavailable()).toBeInTheDocument()
    await waitFor(() => expect(inFile(0)).toBeInTheDocument())
    expect(inFile(1)).toBeInTheDocument()
    expect(inFile(2)).not.toBeInTheDocument()

    await reprocess(2)
    await waitFor(() => expect(unavailable()).not.toBeInTheDocument())
    expect(inFile(0)).toBeInTheDocument()
  })
})
