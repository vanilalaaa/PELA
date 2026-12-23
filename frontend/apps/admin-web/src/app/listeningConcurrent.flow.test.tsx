/** Bản xem trước Listening khi Admin khác sửa cùng job (409 IMPORT_PREVIEW_CHANGED từ #51, review PR #50). */
import { ApiRequestError } from '@pela/api-contract'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import sampleCsv from '@pela/fixtures/mock/listening-import.csv?raw'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import { createMockListening } from '@/features/question-bank/infrastructure/mock/createMockListening'
import { ListeningImportPage } from '@/features/question-bank/presentation/ListeningImportPage'
import { AUTOSAVE_MS } from '@/features/question-bank/presentation/useClipsDraft'

const header = sampleCsv.split(/\r?\n/)[0]!
function firstClips(n: number): string {
  const lines = sampleCsv.split(/\r?\n/).slice(1).filter(Boolean)
  const codes: string[] = []
  const out = [header]
  for (const l of lines) {
    const code = l.split(',')[0]!
    if (!codes.includes(code)) codes.push(code)
    if (codes.length > n) break
    out.push(l)
  }
  return out.join('\r\n')
}

/**
 * Cổng do test mở: yêu cầu giả dừng ở `pass()` tới khi test gọi `open()`. Không dùng hẹn giờ để test không phụ thuộc tốc độ máy.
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

const fromB = 'Admin B rewrote this question.'

/** Job 2 bài đã có giọng và audio (lưu được), trang xem trước của Admin A; `whileSaving` chen vào lúc server đang lưu. */
async function setup() {
  const hooks: { whileSaving?: () => Promise<void> } = {}
  const mock = createMockListening({ whileSaving: async () => hooks.whileSaving?.() })
  const jobId = mock.createJob(firstClips(2))
  const job = await mock.import.getImport(jobId)
  const drafts = job.clips.map((c) => {
    const speakers = [...new Set(c.draft.lines.map((l) => l.speaker))]
    return { ...c.draft, voices: Object.fromEntries(speakers.map((s, k) => [s, k === 0 ? 'Kore' : 'Puck'])) }
  })
  await mock.import.patchPreview(jobId, drafts)
  await mock.import.generateAudio(jobId, 0)
  await mock.import.generateAudio(jobId, 1)

  const patch = vi.spyOn(mock.import, 'patchPreview')
  const router = createMemoryRouter(
    [
      { path: '/new', element: <ListeningImportPage /> },
      { path: '/question-bank', element: <p>trang danh sách</p> },
    ],
    { initialEntries: [`/new?job=${jobId}`] },
  )
  render(
    <TestProviders listening={{ import: mock.import, catalog: mock.catalog }}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-01' }))
  /** Admin B sửa câu hỏi 1 của bài 2 trên server (phiên khác, không đổi audio). */
  const editByB = async () => {
    const server = await mock.import.getImport(jobId)
    await mock.import.patchPreview(
      jobId,
      server.clips.map((c, i) => (i === 1 ? { ...c.draft, questions: c.draft.questions.map((q, k) => (k === 0 ? { ...q, text: fromB } : q)) } : c.draft)),
    )
  }
  return { mock, jobId, patch, router, hooks, editByB, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}

const card = (n: number) => document.getElementById(`clip-card-${n}`)!
const questionBox = (n: number) => within(card(n)).getByRole('textbox', { name: `${t('listening.clip.text')} 1` })
const titleBox = (n: number) => within(card(n)).getAllByRole('textbox')[0]!
const saveButton = () => screen.getByRole('button', { name: t('listening.save.action') })
const reloadButton = () => screen.queryByRole('button', { name: t('listening.preview.reload') })
const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))

describe('Listening: 409 IMPORT_PREVIEW_CHANGED (#51) không để bản nháp cũ đè bản của Admin B', () => {
  it('B sửa trong lúc A lưu: thẻ khóa khi đang lưu, A gõ thêm không được gửi, 409 thì không còn PATCH nào, Tải lại ra bản của B', async () => {
    const { mock, jobId, patch, hooks, editByB } = await setup()
    const saving = gate()
    hooks.whileSaving = saving.pass
    await waitFor(() => expect(saveButton()).toBeEnabled(), { timeout: 4000 })
    patch.mockClear()

    fireEvent.click(saveButton())
    await waitFor(() => expect(saving.reached).toHaveBeenCalled())
    // Đang lưu: các bài khóa; A cố gõ thêm vào bài 1.
    expect(titleBox(0)).toBeDisabled()
    expect(reloadButton()).not.toBeInTheDocument()
    fireEvent.change(titleBox(0), { target: { value: 'Admin A typed while saving' } })
    // Admin B sửa bài 2 trong lúc server đang chép audio.
    await editByB()
    patch.mockClear()
    await saving.open()

    const reload = await screen.findByRole('button', { name: t('listening.preview.reload') })
    expect(screen.getByText(t('listening.errors.previewChanged'))).toBeInTheDocument()
    expect(titleBox(0)).toBeDisabled()
    expect(saveButton()).toBeDisabled()
    await wait(AUTOSAVE_MS + 300)
    expect(patch).not.toHaveBeenCalled()
    expect((await mock.import.getImport(jobId)).clips[1]!.draft.questions[0]!.text).toBe(fromB)

    fireEvent.click(reload)
    await waitFor(() => expect(questionBox(1)).toHaveValue(fromB))
    expect(titleBox(0)).toBeEnabled()
    expect(reloadButton()).not.toBeInTheDocument()
  })

  it('Tải lại lỗi mạng: vẫn khóa, chữ trên bài giữ nguyên, nút Tải lại còn; Tải lại lần hai thành công thì mở khóa theo server', async () => {
    const { mock, patch, hooks, editByB } = await setup()
    hooks.whileSaving = editByB
    await waitFor(() => expect(saveButton()).toBeEnabled(), { timeout: 4000 })
    const before = (titleBox(0) as HTMLInputElement).value
    fireEvent.click(saveButton())
    const reload = await screen.findByRole('button', { name: t('listening.preview.reload') })
    hooks.whileSaving = undefined
    patch.mockClear()

    vi.spyOn(mock.import, 'getImport').mockRejectedValueOnce(new ApiRequestError(0, 'NETWORK', 'offline'))
    fireEvent.click(reload)
    await screen.findByText(t('listening.errors.network'))
    expect(titleBox(0)).toBeDisabled()
    expect(titleBox(0)).toHaveValue(before)
    expect(saveButton()).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: t('listening.preview.reload') }))
    await waitFor(() => expect(questionBox(1)).toHaveValue(fromB))
    expect(titleBox(0)).toBeEnabled()
    expect(patch).not.toHaveBeenCalled()
  })

  it('Xử lý lại trả 409 khi hộp thoại Xóa đang mở: hộp thoại tự đóng, không PATCH nào; chữ chưa lưu thì rời trang vẫn hỏi', async () => {
    const { mock, jobId, patch, router, user, editByB } = await setup()
    await editByB()
    patch.mockClear()
    const checking = gate()
    vi.spyOn(mock.import, 'reprocess').mockImplementation(async () => {
      await checking.pass()
      throw new ApiRequestError(409, 'IMPORT_PREVIEW_CHANGED', 'changed')
    })

    fireEvent.click(within(card(1)).getByRole('button', { name: t('listening.clip.reprocessAria', { n: 2 }) }))
    await waitFor(() => expect(checking.reached).toHaveBeenCalled())
    // Trong lúc chờ: A sửa tiêu đề bài 1 rồi mở hộp thoại Xóa bài 1.
    fireEvent.change(titleBox(0), { target: { value: 'Admin A title' } })
    fireEvent.click(within(card(0)).getByRole('button', { name: t('listening.clip.deleteAria', { n: 1 }) }))
    expect(await screen.findByText(t('listening.clip.deleteTitle'))).toBeInTheDocument()
    await checking.open()

    await screen.findByRole('button', { name: t('listening.preview.reload') })
    await waitFor(() => expect(screen.queryByText(t('listening.clip.deleteTitle'))).not.toBeInTheDocument())
    await wait(AUTOSAVE_MS + 300)
    expect(patch).not.toHaveBeenCalled()
    expect(titleBox(0)).toHaveValue('Admin A title')
    const server = await mock.import.getImport(jobId)
    expect(server.clips).toHaveLength(2)
    expect(server.clips[1]!.draft.questions[0]!.text).toBe(fromB)

    void act(() => void router.navigate('/question-bank'))
    expect(await screen.findByText(t('common.unsaved.description'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('common.unsaved.stay') }))
    expect(router.state.location.pathname).toBe('/new')
  })
})
