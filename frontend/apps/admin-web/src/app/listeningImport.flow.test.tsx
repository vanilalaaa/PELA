/** Luồng nhập Listening đầu-cuối (trang + hook + mock server giả). Đặt ở app/ vì nối hạ tầng mock vào giao diện. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ApiRequestError } from '@pela/api-contract'
import userEvent from '@testing-library/user-event'
import errorsCsv from '@pela/fixtures/mock/listening-import-errors.csv?raw'
import noUrlCsv from '@pela/fixtures/mock/listening-import-nourl.csv?raw'
import sampleCsv from '@pela/fixtures/mock/listening-import.csv?raw'
import ttsFailCsv from '@pela/fixtures/mock/listening-import-ttsfail.csv?raw'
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

function setup(csv: string, opts: { ttsMs?: number; catalogConnected?: boolean; reuse?: { mock: ReturnType<typeof createMockListening>; jobId: string } } = {}) {
  const mock = opts.reuse?.mock ?? createMockListening({ ttsMs: opts.ttsMs ?? 0 })
  const jobId = opts.reuse?.jobId ?? mock.createJob(csv)
  const patch = vi.spyOn(mock.import, 'patchPreview')
  const router = createMemoryRouter(
    [
      { path: '/new', element: <ListeningImportPage /> },
      { path: '/question-bank', element: <p>trang danh sách</p> },
      { path: '/question-bank/listening/:id', element: <p>sửa bài</p> },
    ],
    { initialEntries: [`/new?job=${jobId}`] },
  )
  const { unmount } = render(
    <TestProviders listening={{ import: mock.import, catalog: mock.catalog, catalogConnected: opts.catalogConnected ?? true }}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, jobId, router, patch, unmount, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}

const card = (n: number) => document.getElementById(`clip-card-${n}`)!
const saveButton = () => screen.getByRole('button', { name: t('listening.save.action') })
const generateButton = (n: number) => within(card(n)).getByRole('button', { name: /Tạo (lại )?audio|Đang tạo/ })

describe('PreviewEditor: hiển thị và lỗi', () => {
  it('mỗi bài nghe là một thẻ: tiêu đề, topic, level, lời thoại, giọng, câu hỏi và audio "Chưa có audio"', async () => {
    setup(firstClips(2))
    expect(await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-01' }))).toBeInTheDocument()
    const c = card(0)
    expect(within(c).getByDisplayValue('Ordering a Meal')).toBeInTheDocument()
    expect(within(c).getByDisplayValue('Daily Life')).toBeInTheDocument()
    expect(within(c).getByDisplayValue('A1')).toBeInTheDocument()
    expect(within(c).getAllByDisplayValue(/Kore|Puck/)).toHaveLength(2)
    expect(within(c).getAllByRole('radio', { name: /Đáp án/ }).length).toBeGreaterThanOrEqual(4)
    expect(screen.getByTestId('audio-state-0')).toHaveTextContent(t('listening.audio.state.none'))
  })

  it('bảng lỗi ở đầu trang theo số dòng CSV; bấm lỗi tới đúng ô; thẻ lỗi có Tạo audio tắt kèm lý do', async () => {
    const { user } = setup(errorsCsv)
    const panel = await screen.findByRole('region', { name: /Còn \d+ lỗi cần sửa/ })
    expect(within(panel).getAllByRole('button').length).toBeGreaterThan(5)
    const answerIssue = within(panel).getAllByRole('button').find((b) => b.textContent?.includes(t('listening.issues.code.ANSWER_INVALID')))!
    expect(answerIssue.textContent).toMatch(/Dòng \d+ · đáp án/)
    await user.click(answerIssue)
    expect(document.activeElement?.id).toMatch(/^clip-\d+-answer-\d+$/)
    // thẻ có lỗi: không tạo audio được
    const idx = [...document.querySelectorAll('[id^=clip-card-]')].findIndex((el) => el.textContent?.includes('E-NOQ-01'))
    expect(generateButton(idx)).toBeDisabled()
    expect(within(card(idx)).getByText(/Còn \d+ lỗi cần sửa/)).toBeInTheDocument()
  })

  it('Lưu vào kho tắt kèm lý do: còn lỗi → còn bao nhiêu lỗi', async () => {
    setup(errorsCsv)
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'E-OK-01' }))
    expect(saveButton()).toBeDisabled()
    expect(within(screen.getByTestId('save-bar')).getByText(/Còn \d+ lỗi cần sửa/)).toBeInTheDocument()
  })
})

describe('PreviewEditor: số lỗi và thanh bước', () => {
  it('tiêu đề, số dòng liệt kê và thanh lưu cùng một số; lỗi không gắn dòng vẫn được liệt kê; lỗi giọng ghi tên người nói', async () => {
    setup(errorsCsv)
    const panel = await screen.findByRole('region', { name: /Còn \d+ lỗi cần sửa/ })
    const n = Number(/Còn (\d+) lỗi/.exec(panel.getAttribute('aria-label')!)![1])
    expect(within(panel).getByRole('heading')).toHaveTextContent(`Còn ${n} lỗi cần sửa`)
    expect(within(panel).getAllByRole('button')).toHaveLength(n)
    expect(within(screen.getByTestId('save-bar')).getByText(`Còn ${n} lỗi cần sửa`)).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: /Chưa chọn giọng cho người nói [A-Z]/ })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: /Câu hỏi \d+: .*lựa chọn/i })).toBeInTheDocument()
    // mỗi lỗi hiện đúng một lần (lỗi server không chi tiết trùng lỗi client có chi tiết bị gộp)
    const texts = within(panel).getAllByRole('button').map((b) => b.textContent)
    expect(new Set(texts).size).toBe(texts.length)
    expect(texts.filter((x) => /: 4 lựa chọn phải khác nhau/.test(x ?? '') && !/Câu hỏi/.test(x ?? ''))).toHaveLength(0)
    expect(texts.filter((x) => /Chưa chọn giọng cho người nói\.$/.test(x ?? ''))).toHaveLength(0)
  })

  it('lỗi không gắn dòng CSV (dòng thoại Admin vừa thêm) vẫn được liệt kê kèm "Bài n"', async () => {
    const { user } = setup(firstClips(1))
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-01' }))
    await user.click(within(card(0)).getByRole('button', { name: t('listening.clip.addLine') }))
    const panel = await screen.findByRole('region', { name: /Còn 1 lỗi cần sửa/ })
    expect(within(panel).getAllByRole('button')).toHaveLength(1)
    expect(within(panel).getByRole('button')).toHaveTextContent(/^Bài 1 · tiếng Anh/)
    expect(within(screen.getByTestId('save-bar')).getByText('Còn 1 lỗi cần sửa')).toBeInTheDocument()
  })

  it('còn lỗi: đang ở bước 2; hết lỗi: bước 3 "Giọng và audio" sáng và bước 2 hoàn thành', async () => {
    setup(errorsCsv)
    await screen.findByRole('region', { name: /Còn \d+ lỗi cần sửa/ })
    const steps = () => screen.getByRole('list', { name: t('listening.steps.label') })
    expect(within(steps()).getByText(t('listening.steps.preview')).closest('li')).toHaveAttribute('aria-current', 'step')
  })

  it('hết lỗi: bước 3 sáng', async () => {
    setup(firstClips(1))
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-01' }))
    const steps = screen.getByRole('list', { name: t('listening.steps.label') })
    expect(within(steps).getByText(t('listening.steps.audio')).closest('li')).toHaveAttribute('aria-current', 'step')
    expect(within(steps).getByText(t('listening.steps.preview')).closest('li')).not.toHaveAttribute('aria-current')
    expect(within(steps).getByText(t('listening.steps.preview')).closest('li')!.querySelector('svg')).not.toBeNull()
  })

  it('mỗi câu hỏi có nhãn hiện "Câu hỏi" và "Giải thích" gắn với ô nhập', async () => {
    setup(firstClips(1))
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-01' }))
    const c = card(0)
    expect(within(c).getAllByText(t('listening.clip.questionLabel')).length).toBeGreaterThan(0)
    const q = c.querySelector(`label[for]`) as HTMLLabelElement
    expect(q).not.toBeNull()
    const label = [...c.querySelectorAll('label')].find((l) => l.textContent === t('listening.clip.explanationLabel'))!
    expect(document.getElementById(label.htmlFor)).toBeInstanceOf(HTMLTextAreaElement)
    const qLabel = [...c.querySelectorAll('label')].find((l) => l.textContent === t('listening.clip.questionLabel'))!
    expect(document.getElementById(qLabel.htmlFor)).toBeInstanceOf(HTMLInputElement)
  })
})

describe('PreviewEditor: tự lưu và rời trang', () => {
  it('sửa xong ~800 ms tự PATCH preview một lần (gộp nhiều lần gõ); báo Đã lưu', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const { patch } = setup(firstClips(1))
      const title = await screen.findByDisplayValue('Ordering a Meal')
      fireEvent.change(title, { target: { value: 'Ordering a Meal 2' } })
      fireEvent.change(title, { target: { value: 'Ordering a Meal 23' } })
      expect(screen.getByText(t('listening.preview.dirty'))).toBeInTheDocument()
      expect(patch).not.toHaveBeenCalled()
      await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_MS + 50))
      await waitFor(() => expect(patch).toHaveBeenCalledTimes(1))
      expect(patch.mock.calls[0]![1][0]!.title).toBe('Ordering a Meal 23')
      expect(await screen.findByText(t('listening.preview.saved'))).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('đang có thay đổi chưa lưu: rời trang hỏi xác nhận', async () => {
    const { router, user } = setup(firstClips(1))
    const title = await screen.findByDisplayValue('Ordering a Meal')
    fireEvent.change(title, { target: { value: 'Khác' } })
    void act(() => void router.navigate('/question-bank'))
    expect(await screen.findByText(t('common.unsaved.description'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('common.unsaved.stay') }))
    expect(router.state.location.pathname).toBe('/new')
  })
})

describe('PreviewEditor: audio từng bài', () => {
  it('chưa chọn giọng → 422 báo đúng câu; chọn giọng rồi Tạo audio → Đã có audio kèm thời lượng và trình phát', async () => {
    const { user } = setup(firstClips(1))
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-01' }))
    // bỏ giọng của người nói B
    const voiceB = within(card(0)).getAllByRole('combobox').find((el) => (el as HTMLSelectElement).value === 'Puck')!
    await user.selectOptions(voiceB, '')
    expect((await screen.findAllByRole('button', { name: new RegExp(t('listening.issues.code.VOICE_REQUIRED')) })).length).toBeGreaterThan(0)
    expect(generateButton(0)).toBeDisabled()
    await user.selectOptions(voiceB, 'Puck')
    await waitFor(() => expect(generateButton(0)).toBeEnabled())
    await user.click(generateButton(0))
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio · \d+:\d\d/))
    expect(within(card(0)).getByLabelText(t('listening.audio.listen', { n: 1 }))).toHaveAttribute('src', expect.stringContaining('data:audio/wav'))
  })

  it('đang tạo audio: ô nhập của bài đó bị khóa, bài khác vẫn sửa được; xong thì mở lại', async () => {
    // ttsMs đủ dài để bước kiểm "đang tạo" không trượt khi máy bận (chạy song song nhiều file test).
    const { user } = setup(firstClips(2), { ttsMs: 600 })
    await screen.findByText(t('listening.clip.heading', { n: 2, code: 'A1-DLF-02' }))
    await user.click(generateButton(0))
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(t('listening.audio.state.generating')))
    expect(within(card(0)).getByDisplayValue('Ordering a Meal')).toBeDisabled()
    expect(within(card(1)).getByDisplayValue('At the Supermarket')).toBeEnabled()
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/), { timeout: 4000 })
    expect(within(card(0)).getByDisplayValue('Ordering a Meal')).toBeEnabled()
  })

  it('tải lại trang giữa lúc đang tạo: lấy trạng thái thật từ GET job (chưa có audio), không tự gọi tạo lại', async () => {
    const first = setup(firstClips(1), { ttsMs: 200 })
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-01' }))
    const generate = vi.spyOn(first.mock.import, 'generateAudio')
    await first.user.click(generateButton(0))
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(t('listening.audio.state.generating')))
    first.unmount()
    setup(firstClips(1), { reuse: { mock: first.mock, jobId: first.jobId } })
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-01' }))
    expect(screen.getByTestId('audio-state-0')).not.toHaveTextContent(t('listening.audio.state.generating'))
    expect(within(card(0)).getByDisplayValue('Ordering a Meal')).toBeEnabled()
    expect(generate).toHaveBeenCalledTimes(1)
  })

  it('audio khớp nhưng không có audioUrl: vẫn "Đã có audio", trình phát tắt kèm ghi chú, không báo lỗi, lưu được', async () => {
    const { user, mock, jobId } = setup(noUrlCsv)
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-NOURL-01' }))
    await user.click(generateButton(0))
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/))
    await user.click(generateButton(1))
    await waitFor(() => expect(screen.getByTestId('audio-state-1')).toHaveTextContent(/Đã có audio/))
    await waitFor(() => expect(within(card(0)).getByText(t('listening.audio.noPreview'))).toBeInTheDocument())
    expect(within(card(0)).queryByLabelText(t('listening.audio.listen', { n: 1 }))).not.toBeInTheDocument()
    expect(within(card(1)).getByLabelText(t('listening.audio.listen', { n: 2 }))).toBeInTheDocument()
    expect(within(card(1)).queryByText(t('listening.audio.noPreview'))).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await waitFor(() => expect(saveButton()).toBeEnabled())
    await user.click(saveButton())
    await waitFor(async () => expect((await mock.import.getImport(jobId)).status).toBe('saved'))
  })

  it('đổi lời thoại → Cần tạo lại audio; đổi tiêu đề thì giữ Đã có audio', async () => {
    const { user } = setup(firstClips(1))
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-01' }))
    await user.click(generateButton(0))
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/))
    fireEvent.change(within(card(0)).getByDisplayValue('Ordering a Meal'), { target: { value: 'Tên khác' } })
    await waitFor(() => expect(screen.getByText(t('listening.preview.saved'))).toBeInTheDocument())
    expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/)
    fireEvent.change(within(card(0)).getByLabelText(`${t('listening.clip.en')} 1`), { target: { value: 'Hello again, how are you today?' } })
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(t('listening.audio.state.stale')))
    expect(generateButton(0)).toHaveTextContent(t('listening.audio.regenerate'))
  })

  it('tạo audio lỗi (500) → "Tạo audio thất bại. Vui lòng thử lại."; 429 → câu giới hạn', async () => {
    const { user } = setup(ttsFailCsv)
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-TTSFAIL-01' }))
    await user.click(generateButton(0))
    await waitFor(() => expect(within(card(0)).getAllByText(t('listening.audio.state.failed')).length).toBeGreaterThan(0))
    await user.click(generateButton(1))
    expect(await within(card(1)).findByText(t('listening.errors.rateLimited'))).toBeInTheDocument()
  })
})

describe('PreviewEditor: thẻ bài, xóa, xử lý lại và lưu', () => {
  it('Xóa bài: hỏi xác nhận; backend gán audio theo vị trí nên bài sau không giữ "Đã có audio" của bài trước đó; không xóa được bài cuối', async () => {
    const { user, patch } = setup(firstClips(2))
    await screen.findByText(t('listening.clip.heading', { n: 2, code: 'A1-DLF-02' }))
    await user.click(generateButton(1))
    await waitFor(() => expect(screen.getByTestId('audio-state-1')).toHaveTextContent(/Đã có audio/))
    await user.click(screen.getByRole('button', { name: t('listening.clip.deleteAria', { n: 1 }) }))
    expect(await screen.findByText(t('listening.clip.deleteBody'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('listening.clip.deleteConfirm') }))
    await waitFor(() => expect(patch).toHaveBeenCalled())
    expect(await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-02' }))).toBeInTheDocument()
    expect(screen.getByTestId('audio-state-0')).toHaveTextContent(t('listening.audio.state.none'))
    expect(screen.getByTestId('audio-state-0')).not.toHaveTextContent(/Đã có audio/)
    expect(screen.getByRole('button', { name: t('listening.clip.deleteAria', { n: 1 }) })).toBeDisabled()
  })

  it('Xóa bài ở giữa: bài phía sau thành "Cần tạo lại audio" theo phản hồi server, bài đứng trước giữ nguyên; Lưu vào kho bị tắt', async () => {
    const { user, patch } = setup(firstClips(3))
    await screen.findByText(t('listening.clip.heading', { n: 3, code: 'A1-DLF-03' }))
    for (const n of [0, 1, 2]) {
      await user.click(generateButton(n))
      await waitFor(() => expect(screen.getByTestId(`audio-state-${n}`)).toHaveTextContent(/Đã có audio/))
    }
    await user.click(screen.getByRole('button', { name: t('listening.clip.deleteAria', { n: 2 }) }))
    await user.click(await screen.findByRole('button', { name: t('listening.clip.deleteConfirm') }))
    await waitFor(() => expect(patch).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByTestId('audio-state-1')).toHaveTextContent(t('listening.audio.state.stale')))
    expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/)
    expect(saveButton()).toBeDisabled()
  })

  it('đánh dấu "cần tạo lại" do lưu báo lệch không sống sót qua lần đồng bộ kế tiếp: lấy lại trạng thái audio từ phản hồi server', async () => {
    const { user, mock, jobId } = setup(firstClips(1))
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-01' }))
    await user.click(generateButton(0))
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/))
    // server báo lệch khi lưu: thẻ bị đánh dấu cần tạo lại dù GET job vẫn nói khớp
    vi.spyOn(mock.import, 'save').mockRejectedValueOnce(new ApiRequestError(409, 'AUDIO_OUT_OF_DATE', 'x', { clipIndexes: [0] }))
    await user.click(saveButton())
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(t('listening.audio.state.stale')))
    // sửa tiêu đề → PATCH → phản hồi server (audio vẫn khớp) thay cho đánh dấu cũ
    fireEvent.change(within(card(0)).getByDisplayValue('Ordering a Meal'), { target: { value: 'Tên khác' } })
    await waitFor(() => expect(screen.getByText(t('listening.preview.saved'))).toBeInTheDocument())
    expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/)
    expect((await mock.import.getImport(jobId)).clips[0]!.audio.state).toBe('ready')
  })

  it('Xử lý lại một bài gọi reprocess và báo đã xử lý', async () => {
    const { user, mock } = setup(firstClips(1))
    const reprocess = vi.spyOn(mock.import, 'reprocess')
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-01' }))
    await user.click(screen.getByRole('button', { name: t('listening.clip.reprocessAria', { n: 1 }) }))
    await waitFor(() => expect(reprocess).toHaveBeenCalledWith(expect.any(String), 0))
  })

  it('Lưu vào kho: tắt kèm "Còn n bài nghe chưa có audio"; đủ audio thì bật, lưu xong về danh sách lọc theo topic + level', async () => {
    const { user, router } = setup(firstClips(2))
    await screen.findByText(t('listening.clip.heading', { n: 2, code: 'A1-DLF-02' }))
    expect(saveButton()).toBeDisabled()
    expect(screen.getByText(t('listening.save.blocked.audio', { count: 2 }))).toBeInTheDocument()
    await user.click(generateButton(0))
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/))
    expect(screen.getByText(t('listening.save.blocked.audio', { count: 1 }))).toBeInTheDocument()
    await user.click(generateButton(1))
    await waitFor(() => expect(saveButton()).toBeEnabled())
    await user.click(saveButton())
    await waitFor(() => expect(router.state.location.pathname).toBe('/question-bank'))
    expect(router.state.location.search).toBe('?tab=listening&topic=Daily+Life&cefrLevel=A1')
  })

  it('danh sách chưa nối API: lưu xong mở trang tóm tắt "Đã lưu n bài nghe", không chuyển sang danh sách', async () => {
    const { user, router } = setup(firstClips(1), { catalogConnected: false })
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-01' }))
    await user.click(generateButton(0))
    await waitFor(() => expect(saveButton()).toBeEnabled())
    await user.click(saveButton())
    expect(await screen.findByText(t('listening.save.summaryTitle', { count: 1 }))).toBeInTheDocument()
    expect(screen.getByText(t('listening.save.devBanner'))).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/new')
    expect(screen.getByRole('link', { name: 'Ordering a Meal' })).toHaveAttribute('href', expect.stringMatching(/^\/question-bank\/listening\/.+/))
  })

  it('lưu bị 409 AUDIO_OUT_OF_DATE: báo, đánh dấu Cần tạo lại audio, không bài nào được lưu', async () => {
    const { user, mock } = setup(firstClips(1))
    await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-DLF-01' }))
    await user.click(generateButton(0))
    await waitFor(() => expect(saveButton()).toBeEnabled())
    // server lệch: audio không còn khớp tại thời điểm lưu
    vi.spyOn(mock.import, 'save').mockRejectedValueOnce(Object.assign(new (await import('@pela/api-contract')).ApiRequestError(409, 'AUDIO_OUT_OF_DATE', 'x', { clipIndexes: [0] })))
    await user.click(saveButton())
    expect(await screen.findByText(t('listening.errors.audioOutOfDate', { count: 1 }))).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(t('listening.audio.state.stale')))
    expect(saveButton()).toBeDisabled()
  })
})
