import { ApiRequestError } from '@pela/api-contract'
import { QueryClient } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockListening, type MockListening } from '@/features/question-bank/infrastructure/mock/createMockListening'
import { ListeningClipEditPage } from '@/features/question-bank/presentation/ListeningClipEditPage'
import { QuestionBankPage } from '@/features/question-bank/presentation/QuestionBankPage'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'

const { notify } = vi.hoisted(() => ({ notify: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/core/ui/notify', () => ({ notify }))
beforeEach(() => {
  notify.success.mockClear()
  notify.error.mockClear()
})

/** Danh sách, thứ tự và sửa bài đã lưu, đầu-cuối với server giả (app/ vì nối hạ tầng mock vào giao diện). */

function setup(path: string, opts: { mock?: MockListening; queryClient?: QueryClient } = {}) {
  const mock = opts.mock ?? createMockListening()
  const router = createMemoryRouter(
    [
      { path: '/question-bank', element: <QuestionBankPage /> },
      { path: '/question-bank/new/listening', element: <p>trang nhập</p> },
      { path: '/question-bank/listening/:itemId', element: <ListeningClipEditPage /> },
    ],
    { initialEntries: [path] },
  )
  render(
    <TestProviders listening={{ import: mock.import, catalog: mock.catalog }} queryClient={opts.queryClient}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, router, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}

const SEED_TRAVEL = 'c1100000-0000-4000-8000-000000000001'
const WITH_AUDIO = 'c1c00000-0000-4000-8000-000000000001'
const RETIRED = 'c1c00000-0000-4000-8000-000000000013'

describe('Danh sách bài nghe', () => {
  it('hiện bài nghe theo cột đã chốt, không có Độ khó; bài seed chưa có audio có Badge cảnh báo', async () => {
    setup('/question-bank?tab=listening')
    expect(await screen.findByRole('table', { name: t('listening.list.caption') })).toBeInTheDocument()
    for (const col of ['title', 'topic', 'level', 'questions', 'duration', 'status', 'created'] as const) expect(screen.getAllByRole('columnheader', { name: new RegExp(t(`listening.list.cols.${col}`)) }).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Độ khó/)).not.toBeInTheDocument()
    expect(screen.getAllByText(t('listening.list.noAudio')).length).toBeGreaterThan(0)
    expect(screen.getAllByText(t('listening.list.status.published')).length).toBeGreaterThan(0)
  })

  it('cột Topic không ngắt dòng, cắt … kèm title đầy đủ', async () => {
    setup('/question-bank?topic=Daily+Life')
    await screen.findByRole('table')
    const cell = screen.getAllByTitle('Daily Life')[0]!
    expect(cell).toHaveClass('truncate')
  })

  it('tab nằm trên URL; nút Thêm bài nghe chỉ ở tab Listening và dẫn tới trang nhập', async () => {
    const { user, router } = setup('/question-bank?tab=listening')
    await user.click(await screen.findByRole('tab', { name: t('listening.tabs.writing') }))
    expect(router.state.location.search).toBe('?tab=writing')
    expect(screen.queryByRole('link', { name: t('listening.list.add') })).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: t('listening.tabs.listening') }))
    await user.click(await screen.findByRole('link', { name: t('listening.list.add') }))
    expect(router.state.location.pathname).toBe('/question-bank/new/listening')
  })

  it('lọc topic, level, trạng thái và tìm theo tiêu đề không dấu; Xóa bộ lọc', async () => {
    const { user, router } = setup('/question-bank')
    await screen.findByRole('table')
    await user.selectOptions(screen.getByLabelText(t('listening.list.topic')), 'Travel')
    expect(router.state.location.search).toContain('topic=Travel')
    await waitFor(() => expect(screen.getAllByRole('row').slice(1).every((r) => within(r).queryAllByText('Travel').length > 0)).toBe(true))
    await user.selectOptions(screen.getByLabelText(t('listening.list.statusLabel')), 'retired')
    await waitFor(() => expect(screen.getAllByText(t('listening.list.status.retired')).length).toBeGreaterThan(0))
    await user.click(screen.getAllByRole('button', { name: t('state.noResults.clear') })[0]!)
    expect(router.state.location.search).toBe('')
    fireEvent.change(screen.getByLabelText(t('listening.list.searchLabel')), { target: { value: 'CHECK-IN' } })
    expect(await screen.findByText('At the check-in desk', {}, { timeout: 2000 })).toBeInTheDocument()
  })

  it('dải "Bản nhập đang chạy": job sẵn sàng xem trước có liên kết mở đúng bản xem trước', async () => {
    const mock = createMockListening()
    const jobId = mock.createJob('clip_code,title,topic,cefr_level,row_type,speaker,voice,text_en,text_vi,question_type,option_a,option_b,option_c,option_d,answer,explanation\nX1,T,Daily Life,A1,line,A,Kore,Hi,Chao,,,,,,,')
    setup('/question-bank', { mock })
    const strip = await screen.findByRole('region', { name: t('listening.list.jobs.title') })
    expect(within(strip).getByText(t('listening.job.status.preview_ready'))).toBeInTheDocument()
    expect(within(strip).getByRole('link', { name: t('listening.list.jobs.open') })).toHaveAttribute('href', `/question-bank/new/listening?job=${jobId}`)
  })

  it('Ngừng sử dụng từ danh sách: hỏi xác nhận đúng câu, xong chuyển Đã ngừng', async () => {
    const { user, mock } = setup('/question-bank?topic=Travel&cefrLevel=A2&status=published')
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: t('table.rowActions', { name: 'At the check-in desk' }) }))
    await user.click(await screen.findByRole('menuitem', { name: t('listening.list.retire') }))
    expect(await screen.findByText(t('listening.list.retireBody'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('listening.list.retire') }))
    await waitFor(async () => expect((await mock.import.getClip(SEED_TRAVEL)).status).toBe('retired'))
  })
})

describe('Thứ tự bài nghe (kéo thả chỉ bật khi đủ điều kiện)', () => {
  it('lần lượt hiện đúng gợi ý của điều kiện còn thiếu rồi bật', async () => {
    const { user } = setup('/question-bank')
    await screen.findByRole('table')
    expect(screen.getByText(t('listening.list.order.needTopicLevel'))).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText(t('listening.list.topic')), 'Daily Life')
    await user.selectOptions(screen.getByLabelText(t('listening.list.level')), 'A1')
    expect(await screen.findByText(t('listening.list.order.needPublished'))).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText(t('listening.list.statusLabel')), 'published')
    expect(await screen.findByText(t('listening.list.order.active'))).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Kéo để đổi thứ tự/ }).length).toBeGreaterThan(1)
    expect(screen.queryByRole('navigation', { name: t('table.pagination') })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(t('listening.list.searchLabel')), { target: { value: 'a' } })
    expect(await screen.findByText(t('listening.list.order.needNoSearch'), {}, { timeout: 2000 })).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: /Kéo để đổi thứ tự/ })).toHaveLength(0)
  })

  it('Xuống lưu ngay thứ tự mới (API-26) và đổi vị trí; lỗi thì trả về thứ tự cũ kèm thông báo', async () => {
    const { user, mock } = setup('/question-bank?topic=Daily+Life&cefrLevel=A1&status=published')
    await screen.findByText(t('listening.list.order.active'))
    const order = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => r.querySelector('td:nth-of-type(2)')?.textContent)
    const before = order()
    const reorder = vi.spyOn(mock.catalog, 'reorder')
    await user.click(screen.getAllByRole('button', { name: /Chuyển .* xuống/ })[0]!)
    await waitFor(() => expect(reorder).toHaveBeenCalledTimes(1))
    expect(reorder.mock.calls[0]![0]).toBe('Daily Life')
    expect(reorder.mock.calls[0]![1]).toBe('A1')
    await waitFor(() => expect(order()[0]).toBe(before[1]))

    reorder.mockRejectedValueOnce(new ApiRequestError(500, 'INTERNAL_ERROR', 'x'))
    const afterFirst = order()
    await user.click(screen.getAllByRole('button', { name: /Chuyển .* xuống/ })[0]!)
    await waitFor(() => expect(reorder).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(order()).toEqual(afterFirst))
  })
})

describe('Sửa bài nghe đã lưu', () => {
  it('bài seed chưa có audio: nhắc chọn giọng, không đưa pending:// vào <audio>, Lưu tắt tới khi chọn giọng và tạo audio', async () => {
    const { user, mock } = setup(`/question-bank/listening/${SEED_TRAVEL}`)
    expect(await screen.findByText(t('listening.edit.noAudioNote'))).toBeInTheDocument()
    expect(document.querySelector('audio')).toBeNull()
    expect(document.body.innerHTML).not.toContain('pending://')
    expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
    expect(screen.getByTestId('audio-state-0')).toHaveTextContent(t('listening.audio.state.none'))
    // Tạo audio khi chưa chọn giọng: nút tắt vì còn lỗi thiếu giọng
    expect(screen.getByRole('button', { name: t('listening.audio.generate') })).toBeDisabled()
    const voiceSelects = () => screen.getAllByRole('combobox').filter((el) => el.id.includes('-voice-') && (el as HTMLSelectElement).options?.[0]?.value === '')
    await waitFor(() => expect(voiceSelects()).toHaveLength(2))
    await user.selectOptions(voiceSelects()[0]!, 'Kore')
    await user.selectOptions(voiceSelects()[1]!, 'Puck')
    await user.click(await screen.findByRole('button', { name: t('listening.audio.generate') }))
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/))
    expect(document.querySelector('audio')).toHaveAttribute('src', expect.stringContaining('data:audio/wav'))
    await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
    await waitFor(async () => expect(await mock.import.getClip(SEED_TRAVEL)).toMatchObject({ hasAudio: true, voices: { Agent: 'Kore', Traveller: 'Puck' } }))
  })

  it('bài có audio: đổi tiêu đề lưu được không cần tạo lại audio; không đổi topic, level thì PATCH không gửi hai trường này', async () => {
    const { user, mock } = setup(`/question-bank/listening/${WITH_AUDIO}`)
    const title = await screen.findByDisplayValue('Ordering a Meal')
    expect(screen.getByRole('heading', { level: 2, name: 'Ordering a Meal' })).toBeInTheDocument()
    expect(screen.queryByText(/Bài 1 ·/)).not.toBeInTheDocument()
    expect(screen.getByDisplayValue('Daily Life')).toBeEnabled()
    expect(screen.getByDisplayValue('A1')).toBeEnabled()
    expect(screen.queryByText(t('listening.edit.levelWarning'))).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t('listening.clip.reprocess') })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t('listening.clip.addQuestion') })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
    const update = vi.spyOn(mock.import, 'updateClip')
    fireEvent.change(title, { target: { value: 'Ordering a Meal (đã sửa)' } })
    expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/)
    await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
    await waitFor(async () => expect((await mock.import.getClip(WITH_AUDIO)).title).toBe('Ordering a Meal (đã sửa)'))
    const sent = update.mock.calls[0]![1] as Record<string, unknown>
    expect(Object.keys(sent)).not.toContain('topic')
    expect(Object.keys(sent)).not.toContain('cefrLevel')
    expect(notify.success).toHaveBeenCalledWith(t('listening.edit.saved'))
  })

  describe('đổi topic, level (API-40, GAP-130)', () => {
    it('đổi topic: lưu ngay không cần tạo lại audio; bài xếp cuối nhóm mới, toast ghi nhóm mới', async () => {
      const { user, mock } = setup(`/question-bank/listening/${WITH_AUDIO}`)
      await screen.findByDisplayValue('Ordering a Meal')
      const tts = vi.spyOn(mock.import, 'previewClipAudio')
      fireEvent.change(screen.getByDisplayValue('Daily Life'), { target: { value: 'Travel' } })
      expect(screen.queryByText(t('listening.edit.levelWarning'))).not.toBeInTheDocument()
      expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/)
      await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
      await waitFor(async () => expect(await mock.import.getClip(WITH_AUDIO)).toMatchObject({ topic: 'Travel', cefrLevel: 'A1' }))
      expect(tts).not.toHaveBeenCalled()
      await waitFor(() => expect(notify.success).toHaveBeenCalledWith(t('listening.edit.savedMoved', { topic: 'Travel', level: 'A1' })))
      expect(await screen.findByText('Travel · A1')).toBeInTheDocument()
    })

    it('lưu xong: form dựng lại theo bản server vừa trả về, không theo bản cũ trong cache; không còn gì để lưu', async () => {
      const { user, mock } = setup(`/question-bank/listening/${WITH_AUDIO}`)
      await screen.findByDisplayValue('Ordering a Meal')
      // Tải lại sau khi lưu chậm như backend thật: form không được dựng bằng bản trước khi lưu trong lúc chờ
      const getClip = mock.import.getClip.bind(mock.import)
      vi.spyOn(mock.import, 'getClip').mockImplementation((id) => new Promise((r) => setTimeout(() => r(getClip(id)), 200)))
      fireEvent.change(screen.getByDisplayValue('Daily Life'), { target: { value: 'Travel' } })
      await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
      await waitFor(() => expect(notify.success).toHaveBeenCalled())
      expect(screen.getByLabelText(t('listening.clip.topic'))).toHaveValue('Travel')
      expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
      await waitFor(() => expect(mock.import.getClip).toHaveBeenCalled())
      await new Promise((r) => setTimeout(r, 250))
      expect(screen.getByLabelText(t('listening.clip.topic'))).toHaveValue('Travel')
      expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
    })

    it('đổi level: cảnh báo tạo lại audio, Lưu tắt tới khi tạo audio với level mới; lưu gửi cefrLevel kèm audioToken', async () => {
      const { user, mock } = setup(`/question-bank/listening/${WITH_AUDIO}`)
      await screen.findByDisplayValue('Ordering a Meal')
      const tts = vi.spyOn(mock.import, 'previewClipAudio')
      const update = vi.spyOn(mock.import, 'updateClip')
      await user.selectOptions(screen.getByDisplayValue('A1'), 'B1')
      expect(screen.getByText(t('listening.edit.levelWarning'))).toBeInTheDocument()
      expect(screen.getByTestId('audio-state-0')).toHaveTextContent(t('listening.audio.state.stale'))
      expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
      expect(screen.getByText(t('listening.edit.needAudio'))).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: t('listening.audio.regenerate') }))
      await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/))
      expect(tts.mock.calls[0]![3]).toBe('B1')
      await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
      await waitFor(async () => expect(await mock.import.getClip(WITH_AUDIO)).toMatchObject({ cefrLevel: 'B1', hasAudio: true }))
      expect(update.mock.calls[0]![1]).toMatchObject({ cefrLevel: 'B1', audioToken: expect.any(String) })
      expect(Object.keys(update.mock.calls[0]![1])).not.toContain('topic')
    })

    it('TTS lỗi: báo "Tạo audio thất bại", Lưu vẫn tắt, bài trên server giữ level và audio cũ; thử lại bằng nút Tạo lại audio', async () => {
      const mock = createMockListening()
      await mock.import.updateClip(WITH_AUDIO, { title: 'Ordering TTSFAIL' })
      const { user } = setup(`/question-bank/listening/${WITH_AUDIO}`, { mock })
      await screen.findByDisplayValue('Ordering TTSFAIL')
      await user.selectOptions(screen.getByDisplayValue('A1'), 'B1')
      await user.click(screen.getByRole('button', { name: t('listening.audio.regenerate') }))
      expect(await screen.findByText(t('listening.audio.state.failed'))).toBeInTheDocument()
      expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
      expect(screen.getByRole('button', { name: t('listening.audio.regenerate') })).toBeEnabled()
      expect(await mock.import.getClip(WITH_AUDIO)).toMatchObject({ cefrLevel: 'A1', hasAudio: true })
    })

    it.each([
      ['TTSQUOTA', 'listening.errors.ttsQuotaExhausted'],
      ['TTSBLOCK', 'listening.errors.ttsBlocked'],
      ['TTSFAIL', 'listening.audio.state.failed'],
    ])('tạo audio lỗi %s (API-92): báo đúng câu, Lưu vẫn tắt, bài trên server giữ nguyên', async (code, key) => {
      const mock = createMockListening()
      await mock.import.updateClip(WITH_AUDIO, { title: `Ordering ${code}` })
      const { user } = setup(`/question-bank/listening/${WITH_AUDIO}`, { mock })
      await screen.findByDisplayValue(`Ordering ${code}`)
      await user.selectOptions(screen.getByDisplayValue('A1'), 'B1')
      await user.click(screen.getByRole('button', { name: t('listening.audio.regenerate') }))
      expect(await screen.findByText(t(key))).toBeInTheDocument()
      expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
      expect(await mock.import.getClip(WITH_AUDIO)).toMatchObject({ cefrLevel: 'A1', hasAudio: true })
    })

    it('409 CLIP_MOVED (server chưa có version, trước API-93): tự tải lại bài nghe theo nhóm mới và báo bài đã được chuyển', async () => {
      let raced = false
      let mock: MockListening
      mock = createMockListening({
        clipVersions: false,
        whileMoving: async (id) => {
          if (raced) return
          raced = true
          await mock.import.updateClip(id, { topic: 'Work' })
        },
      })
      const { user } = setup(`/question-bank/listening/${WITH_AUDIO}`, { mock })
      await screen.findByDisplayValue('Ordering a Meal')
      fireEvent.change(screen.getByDisplayValue('Daily Life'), { target: { value: 'Travel' } })
      await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
      expect(await screen.findByText(t('listening.edit.movedReloaded'))).toBeInTheDocument()
      expect(await screen.findByDisplayValue('Work')).toBeInTheDocument()
      expect(screen.getByText('Work · A1')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
      expect(notify.success).not.toHaveBeenCalledWith(expect.stringContaining('Travel'))
    })

    it('bị chuyển nhóm đúng lúc đang lưu (đã gửi baseVersion): 409 CLIP_CHANGED, hỏi như khi bấm Lưu; Tải lại bản mới dựng theo nhóm mới', async () => {
      let raced = false
      let mock: MockListening
      mock = createMockListening({
        whileMoving: async (id) => {
          if (raced) return
          raced = true
          await mock.import.updateClip(id, { topic: 'Work' })
        },
      })
      const { user } = setup(`/question-bank/listening/${WITH_AUDIO}`, { mock })
      await screen.findByDisplayValue('Ordering a Meal')
      fireEvent.change(screen.getByDisplayValue('Daily Life'), { target: { value: 'Travel' } })
      await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
      const dialog = await screen.findByRole('dialog')
      expect(await mock.import.getClip(WITH_AUDIO)).toMatchObject({ topic: 'Work' })
      await user.click(within(dialog).getByRole('button', { name: t('listening.edit.conflict.reload') }))
      expect(screen.getByLabelText(t('listening.clip.topic'))).toHaveValue('Work')
      expect(screen.getByText('Work · A1')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
      expect(notify.success).not.toHaveBeenCalledWith(expect.stringContaining('Travel'))
    })

    /** Admin khác chuyển bài sang Work · B1 (có audio mới theo B1) trong lúc trang này đã đóng. */
    async function movedElsewhere(mock: MockListening) {
      const clip = await mock.import.getClip(WITH_AUDIO)
      const audio = await mock.import.previewClipAudio(WITH_AUDIO, clip.voices, clip.lines, 'B1')
      await mock.import.updateClip(WITH_AUDIO, { topic: 'Work', cefrLevel: 'B1', audioToken: audio.audioToken })
    }

    /** Mở trang sửa, về danh sách rồi mở lại: form dựng từ cache cũ, sau đó query tải lại trả bản mới. */
    async function reopenFromCache(router: ReturnType<typeof setup>['router'], mock: MockListening) {
      await router.navigate('/question-bank?tab=listening')
      await waitFor(() => expect(screen.queryByDisplayValue('Ordering a Meal')).not.toBeInTheDocument())
      await movedElsewhere(mock)
      await router.navigate(`/question-bank/listening/${WITH_AUDIO}`)
    }

    it('mở lại từ cache rồi query trả bản đã bị chuyển nhóm: form chưa sửa dựng lại theo bản mới; chỉ đổi tiêu đề thì PATCH không gửi topic, level', async () => {
      const mock = createMockListening()
      const { user, router } = setup(`/question-bank/listening/${WITH_AUDIO}`, { mock, queryClient: new QueryClient() })
      await screen.findByDisplayValue('Ordering a Meal')
      await reopenFromCache(router, mock)
      expect(await screen.findByText('Work · B1')).toBeInTheDocument()
      expect(screen.getByLabelText(t('listening.clip.topic'))).toHaveValue('Work')
      expect(screen.getByDisplayValue('B1')).toBeInTheDocument()
      expect(screen.queryByText(t('listening.edit.levelWarning'))).not.toBeInTheDocument()
      expect(screen.queryByText(t('listening.edit.changedElsewhere', { topic: 'Work', level: 'B1' }))).not.toBeInTheDocument()
      expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/)
      expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
      const update = vi.spyOn(mock.import, 'updateClip')
      fireEvent.change(screen.getByDisplayValue('Ordering a Meal'), { target: { value: 'Ordering a Meal (đã sửa)' } })
      await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
      await waitFor(() => expect(update).toHaveBeenCalled())
      const sent = update.mock.calls[0]![1] as Record<string, unknown>
      expect(Object.keys(sent)).not.toContain('topic')
      expect(Object.keys(sent)).not.toContain('cefrLevel')
      expect(sent.audioToken).toBeUndefined()
      await waitFor(async () => expect(await mock.import.getClip(WITH_AUDIO)).toMatchObject({ title: 'Ordering a Meal (đã sửa)', topic: 'Work', cefrLevel: 'B1' }))
      expect(notify.success).toHaveBeenCalledWith(t('listening.edit.saved'))
    })

    it('đang sửa dở mà query trả bản đã bị chuyển nhóm: giữ phần đang sửa, báo kèm Tải lại; Lưu hỏi trước, Vẫn lưu đè không kéo bài về nhóm cũ', async () => {
      const mock = createMockListening()
      const queryClient = new QueryClient()
      const { user } = setup(`/question-bank/listening/${WITH_AUDIO}`, { mock, queryClient })
      const title = await screen.findByDisplayValue('Ordering a Meal')
      fireEvent.change(title, { target: { value: 'Ordering a Meal (đang sửa)' } })
      await movedElsewhere(mock)
      await queryClient.invalidateQueries()
      const notice = await screen.findByText(t('listening.edit.changedElsewhere', { topic: 'Work', level: 'B1' }))
      expect(screen.getByDisplayValue('Ordering a Meal (đang sửa)')).toBeInTheDocument()
      expect(screen.getByLabelText(t('listening.clip.topic'))).toHaveValue('Daily Life')
      expect(screen.queryByText(t('listening.edit.levelWarning'))).not.toBeInTheDocument()

      // Câu báo đang hiện nên Lưu đi qua hộp thoại; Vẫn lưu đè chỉ gửi phần Admin đã đổi, không gửi topic/level của bản cũ
      const update = vi.spyOn(mock.import, 'updateClip')
      await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
      const dialog = await screen.findByRole('dialog')
      expect(update).not.toHaveBeenCalled()
      await user.click(within(dialog).getByRole('button', { name: t('listening.edit.conflict.overwrite') }))
      await waitFor(() => expect(update).toHaveBeenCalled())
      expect(Object.keys(update.mock.calls[0]![1])).not.toContain('topic')
      expect(Object.keys(update.mock.calls[0]![1])).not.toContain('cefrLevel')
      await waitFor(async () => expect(await mock.import.getClip(WITH_AUDIO)).toMatchObject({ topic: 'Work', cefrLevel: 'B1' }))
      expect(await screen.findByText('Work · B1')).toBeInTheDocument()
      expect(notice).not.toBeInTheDocument()
    })

    it('đang sửa dở: Tải lại bỏ phần đang sửa và dựng form theo bản mới', async () => {
      const mock = createMockListening()
      const queryClient = new QueryClient()
      const { user } = setup(`/question-bank/listening/${WITH_AUDIO}`, { mock, queryClient })
      fireEvent.change(await screen.findByDisplayValue('Ordering a Meal'), { target: { value: 'Ordering a Meal (đang sửa)' } })
      await movedElsewhere(mock)
      await queryClient.invalidateQueries()
      const notice = await screen.findByText(t('listening.edit.changedElsewhere', { topic: 'Work', level: 'B1' }))
      await user.click(within(notice.parentElement!).getByRole('button', { name: t('listening.edit.reload') }))
      expect(screen.getByDisplayValue('Ordering a Meal')).toBeInTheDocument()
      expect(screen.getByLabelText(t('listening.clip.topic'))).toHaveValue('Work')
      expect(screen.getByText('Work · B1')).toBeInTheDocument()
      expect(screen.queryByText(t('listening.edit.changedElsewhere', { topic: 'Work', level: 'B1' }))).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
    })

    it('query tải lại chỉ đổi URL audio ký tạm: không coi là bản khác, không báo, form giữ nguyên', async () => {
      const mock = createMockListening()
      const queryClient = new QueryClient()
      setup(`/question-bank/listening/${WITH_AUDIO}`, { mock, queryClient })
      fireEvent.change(await screen.findByDisplayValue('Ordering a Meal'), { target: { value: 'Ordering a Meal (đang sửa)' } })
      const getClip = mock.import.getClip.bind(mock.import)
      const fetched = vi.spyOn(mock.import, 'getClip').mockImplementation(async (id) => ({ ...(await getClip(id)), audioUrl: 'https://example.test/signed?token=new' }))
      await queryClient.invalidateQueries()
      await waitFor(() => expect(fetched).toHaveBeenCalled())
      await new Promise((r) => setTimeout(r, 50))
      expect(screen.queryByText(t('listening.edit.changedElsewhere', { topic: 'Daily Life', level: 'A1' }))).not.toBeInTheDocument()
      expect(screen.getByDisplayValue('Ordering a Meal (đang sửa)')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeEnabled()
    })

    describe('bài bị đổi ở nơi khác giữa lúc mở form và lúc lưu (GAP-130)', () => {
      const OTHER_TITLE = 'Ordering a Meal (Admin khác sửa)'

      /** Server giả: lần đọc bài kế tiếp sau `arm()` (lần đọc ngay trước khi lưu hoặc tạo audio) chen bản sửa của Admin khác vào trước. */
      function editedElsewhere() {
        let armed = false
        let mock: MockListening
        mock = createMockListening({
          beforeClipRead: async (id) => {
            if (!armed) return
            armed = false
            await mock.import.updateClip(id, { title: OTHER_TITLE })
          },
        })
        return { mock, arm: () => (armed = true) }
      }

      /** Mở bài và sửa câu hỏi đầu (không đụng tiêu đề, phần Admin khác sửa). */
      async function openAndEditQuestion(mock: MockListening) {
        const question = (await mock.import.getClip(WITH_AUDIO)).questions[0]!.text
        const ctx = setup(`/question-bank/listening/${WITH_AUDIO}`, { mock, queryClient: new QueryClient() })
        await screen.findByDisplayValue('Ordering a Meal')
        fireEvent.change(screen.getByDisplayValue(question), { target: { value: `${question} (đang sửa)` } })
        return { ...ctx, question }
      }

      it('bị đổi: không lưu, hỏi; Tải lại bản mới bỏ phần đang sửa và dựng form theo bản mới', async () => {
        const { mock, arm } = editedElsewhere()
        const { user, question } = await openAndEditQuestion(mock)
        const update = vi.spyOn(mock.import, 'updateClip')
        arm()
        await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByText(t('listening.edit.conflict.title'))).toBeInTheDocument()
        expect(within(dialog).getByText(t('listening.edit.conflict.body'))).toBeInTheDocument()
        expect(update).toHaveBeenCalledTimes(1) // chỉ lần sửa của Admin khác
        await user.click(within(dialog).getByRole('button', { name: t('listening.edit.conflict.reload') }))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(screen.getByDisplayValue(OTHER_TITLE)).toBeInTheDocument()
        expect(screen.getByDisplayValue(question)).toBeInTheDocument()
        expect(screen.queryByText(/\(đang sửa\)/)).not.toBeInTheDocument()
        expect(screen.queryByText(t('listening.edit.changedElsewhere', { topic: 'Daily Life', level: 'A1' }))).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
        expect(update).toHaveBeenCalledTimes(1)
      })

      it('bị đổi: Vẫn lưu đè thì lưu phần đang sửa (ghi đè tiêu đề của Admin khác)', async () => {
        const { mock, arm } = editedElsewhere()
        const { user, question } = await openAndEditQuestion(mock)
        arm()
        await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
        const dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('button', { name: t('listening.edit.conflict.overwrite') }))
        await waitFor(async () => expect((await mock.import.getClip(WITH_AUDIO)).questions[0]!.text).toBe(`${question} (đang sửa)`))
        expect((await mock.import.getClip(WITH_AUDIO)).title).toBe('Ordering a Meal')
        expect(notify.success).toHaveBeenCalledWith(t('listening.edit.saved'))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })

      it('bị đổi: Hủy đóng hộp thoại, giữ phần đang sửa, không lưu; câu báo hiện và bấm Lưu lại thì vẫn hỏi', async () => {
        const { mock, arm } = editedElsewhere()
        const { user, question } = await openAndEditQuestion(mock)
        const update = vi.spyOn(mock.import, 'updateClip')
        arm()
        await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: t('common.cancel') }))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(screen.getByDisplayValue(`${question} (đang sửa)`)).toBeInTheDocument()
        expect(screen.getByDisplayValue('Ordering a Meal')).toBeInTheDocument()
        expect(screen.getByText(t('listening.edit.changedElsewhere', { topic: 'Daily Life', level: 'A1' }))).toBeInTheDocument()
        expect(update).toHaveBeenCalledTimes(1)
        await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
        expect(await screen.findByRole('dialog')).toBeInTheDocument()
        expect(update).toHaveBeenCalledTimes(1)
      })

      it('không bị đổi: đọc lại bài rồi lưu thẳng, không hỏi', async () => {
        const { mock } = editedElsewhere()
        const { user, question } = await openAndEditQuestion(mock)
        const read = vi.spyOn(mock.import, 'getClip')
        const update = vi.spyOn(mock.import, 'updateClip')
        await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
        await waitFor(() => expect(update).toHaveBeenCalled())
        expect(read.mock.invocationCallOrder[0]!).toBeLessThan(update.mock.invocationCallOrder[0]!)
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        await waitFor(async () => expect((await mock.import.getClip(WITH_AUDIO)).questions[0]!.text).toBe(`${question} (đang sửa)`))
      })

      it('lần đọc trước khi lưu chỉ đổi URL audio ký tạm: không hỏi, lưu thẳng', async () => {
        const { mock } = editedElsewhere()
        const { user } = await openAndEditQuestion(mock)
        const getClip = mock.import.getClip.bind(mock.import)
        vi.spyOn(mock.import, 'getClip').mockImplementation(async (id) => ({ ...(await getClip(id)), audioUrl: 'https://example.test/signed?token=new' }))
        const update = vi.spyOn(mock.import, 'updateClip')
        await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
        await waitFor(() => expect(update).toHaveBeenCalled())
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })

      it('Admin khác đã đổi lời thoại và audio: Vẫn lưu đè báo cần tạo lại audio; tạo lại xong thì lưu được, không mất phần đang sửa', async () => {
        let armed = false
        let mock: MockListening
        mock = createMockListening({
          beforeClipRead: async (id) => {
            if (!armed) return
            armed = false
            const clip = await mock.import.getClip(id)
            const lines = clip.lines.map((l, i) => (i === 0 ? { ...l, en: `${l.en} (Admin khác sửa)` } : l))
            const audio = await mock.import.previewClipAudio(id, clip.voices, lines)
            await mock.import.updateClip(id, { lines, audioToken: audio.audioToken })
          },
        })
        const { user, question } = await openAndEditQuestion(mock)
        armed = true
        await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: t('listening.edit.conflict.overwrite') }))
        expect(await screen.findByText(t('listening.errors.regenerationRequired'))).toBeInTheDocument()
        expect(screen.getByDisplayValue(`${question} (đang sửa)`)).toBeInTheDocument()
        const update = vi.spyOn(mock.import, 'updateClip')
        await user.click(screen.getByRole('button', { name: t('listening.audio.regenerate') }))
        await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/))
        await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
        await waitFor(() => expect(notify.success).toHaveBeenCalledWith(t('listening.edit.saved')))
        expect(update.mock.calls.at(-1)![1]).toMatchObject({ audioToken: expect.any(String) })
        const saved = await mock.import.getClip(WITH_AUDIO)
        expect(saved.questions[0]!.text).toBe(`${question} (đang sửa)`)
        expect(saved.hasAudio).toBe(true)
      })

      it('PATCH gửi baseVersion = version của bản đang sửa (API-93)', async () => {
        const { mock } = editedElsewhere()
        const version = (await mock.import.getClip(WITH_AUDIO)).version
        expect(version).toEqual(expect.any(String))
        const { user } = await openAndEditQuestion(mock)
        const update = vi.spyOn(mock.import, 'updateClip')
        await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
        await waitFor(() => expect(update).toHaveBeenCalled())
        expect(update.mock.calls[0]![1]).toMatchObject({ baseVersion: version })
      })

      it('bị đổi giữa lần đọc lại và PATCH: 409 CLIP_CHANGED, không lưu gì, hỏi; Vẫn lưu đè gửi version của bản vừa đọc và lưu được', async () => {
        let armed = false
        let mock: MockListening
        mock = createMockListening({
          beforeClipPatch: async (id) => {
            if (!armed) return
            armed = false
            await mock.import.updateClip(id, { title: OTHER_TITLE })
          },
        })
        const { user, question } = await openAndEditQuestion(mock)
        const update = vi.spyOn(mock.import, 'updateClip')
        armed = true
        await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
        const dialog = await screen.findByRole('dialog')
        expect((await mock.import.getClip(WITH_AUDIO)).questions[0]!.text).toBe(question)
        const latest = await mock.import.getClip(WITH_AUDIO)
        await user.click(within(dialog).getByRole('button', { name: t('listening.edit.conflict.overwrite') }))
        await waitFor(() => expect(notify.success).toHaveBeenCalledWith(t('listening.edit.saved')))
        expect(update.mock.calls.at(-1)![1]).toMatchObject({ baseVersion: latest.version })
        expect((await mock.import.getClip(WITH_AUDIO)).questions[0]!.text).toBe(`${question} (đang sửa)`)
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })

      it('bị đổi ngay trước khi tạo audio: hỏi trước POST …/tts; Vẫn lưu đè thì tạo audio', async () => {
        const { mock, arm } = editedElsewhere()
        const { user } = await openAndEditQuestion(mock)
        const tts = vi.spyOn(mock.import, 'previewClipAudio')
        await user.selectOptions(screen.getByDisplayValue('A1'), 'B1')
        arm()
        await user.click(screen.getByRole('button', { name: t('listening.audio.regenerate') }))
        const dialog = await screen.findByRole('dialog')
        expect(tts).not.toHaveBeenCalled()
        await user.click(within(dialog).getByRole('button', { name: t('listening.edit.conflict.overwrite') }))
        await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/))
        expect(tts).toHaveBeenCalledTimes(1)
        // Đã chấp nhận bản mới: lưu sau đó không hỏi lại
        await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
        await waitFor(async () => expect(await mock.import.getClip(WITH_AUDIO)).toMatchObject({ cefrLevel: 'B1' }))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })
    })

    it('hủy giữa chừng: đổi level rồi đổi lại như cũ thì hết cảnh báo, dùng lại audio cũ, không gọi tạo audio, không có gì để lưu', async () => {
      const { user, mock } = setup(`/question-bank/listening/${WITH_AUDIO}`)
      await screen.findByDisplayValue('Ordering a Meal')
      const tts = vi.spyOn(mock.import, 'previewClipAudio')
      const level = screen.getByDisplayValue('A1')
      await user.selectOptions(level, 'C1')
      expect(screen.getByText(t('listening.edit.levelWarning'))).toBeInTheDocument()
      await user.selectOptions(level, 'A1')
      expect(screen.queryByText(t('listening.edit.levelWarning'))).not.toBeInTheDocument()
      expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/)
      expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
      expect(screen.getByText(t('listening.edit.nothingChanged'))).toBeInTheDocument()
      expect(tts).not.toHaveBeenCalled()
      expect((await mock.import.getClip(WITH_AUDIO)).cefrLevel).toBe('A1')
    })
  })

  it('đổi lời thoại → Cần tạo lại audio, Lưu tắt cho tới khi tạo lại; sau đó lưu được', async () => {
    const { user, mock } = setup(`/question-bank/listening/${WITH_AUDIO}`)
    await screen.findByDisplayValue('Ordering a Meal')
    fireEvent.change(screen.getByLabelText(`${t('listening.clip.en')} 1`), { target: { value: 'Good evening, are you ready to order?' } })
    expect(screen.getByTestId('audio-state-0')).toHaveTextContent(t('listening.audio.state.stale'))
    expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
    expect(screen.getByText(t('listening.edit.needAudio'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('listening.audio.regenerate') }))
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/))
    // đổi tiếp lời thoại sau khi tạo audio → lại cần tạo lại
    fireEvent.change(screen.getByLabelText(`${t('listening.clip.en')} 1`), { target: { value: 'Good night, are you ready to order?' } })
    expect(screen.getByTestId('audio-state-0')).toHaveTextContent(t('listening.audio.state.stale'))
    await user.click(screen.getByRole('button', { name: t('listening.audio.regenerate') }))
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/))
    await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
    await waitFor(async () => expect((await mock.import.getClip(WITH_AUDIO)).lines[0]!.en).toBe('Good night, are you ready to order?'))
  })

  it('bài đã ngừng sử dụng: chỉ xem, ô nhập bị khóa, không có nút Ngừng sử dụng', async () => {
    setup(`/question-bank/listening/${RETIRED}`)
    expect(await screen.findAllByText(t('listening.edit.retiredNote'))).not.toHaveLength(0)
    for (const el of screen.getAllByRole('textbox')) expect((el as HTMLInputElement).readOnly || el.matches(':disabled')).toBe(true)
    expect(screen.queryByRole('button', { name: t('listening.list.retire') })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: t('listening.edit.view') })).toBeInTheDocument()
  })

  it('Ngừng sử dụng ở trang sửa: xác nhận đúng câu rồi chuyển sang chỉ xem', async () => {
    const { user } = setup(`/question-bank/listening/${WITH_AUDIO}`)
    await screen.findByDisplayValue('Ordering a Meal')
    await user.click(screen.getByRole('button', { name: t('listening.list.retire') }))
    expect(await screen.findByText(t('listening.list.retireBody'))).toBeInTheDocument()
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('listening.list.retire') }))
    expect(await screen.findByRole('heading', { level: 1, name: t('listening.edit.view') })).toBeInTheDocument()
  })

  it('không tìm thấy bài: ErrorState có Thử lại', async () => {
    setup('/question-bank/listening/00000000-0000-4000-8000-000000000000')
    expect(await screen.findByText(t('listening.edit.loadFailed'))).toBeInTheDocument()
    expect(screen.getByText(t('listening.errors.notFound'))).toBeInTheDocument()
  })
})

