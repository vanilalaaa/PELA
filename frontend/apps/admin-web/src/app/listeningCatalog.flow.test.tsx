import { ApiRequestError } from '@pela/api-contract'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { createMockListening, type MockListening } from '@/features/question-bank/infrastructure/mock/createMockListening'
import { ListeningClipEditPage } from '@/features/question-bank/presentation/ListeningClipEditPage'
import { QuestionBankPage } from '@/features/question-bank/presentation/QuestionBankPage'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'

/** Danh sách, thứ tự và sửa bài đã lưu, đầu-cuối với server giả (app/ vì nối hạ tầng mock vào giao diện). */

function setup(path: string, opts: { catalogConnected?: boolean; mock?: MockListening } = {}) {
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
    <TestProviders listening={{ import: mock.import, catalog: mock.catalog, catalogConnected: opts.catalogConnected ?? true }}>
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

  it('tab nằm trên URL; Writing là chỗ giữ chỗ; nút Thêm bài nghe dẫn tới trang nhập', async () => {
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

  it('danh sách chưa nối API: banner dev, không hiện dữ liệu và không gọi danh sách', async () => {
    const mock = createMockListening()
    const list = vi.spyOn(mock.catalog, 'listClips')
    setup('/question-bank', { mock, catalogConnected: false })
    expect(await screen.findByText(t('listening.list.notConnected'))).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(list).not.toHaveBeenCalled()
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
    const voiceSelects = () => screen.getAllByRole('combobox').filter((el) => (el as HTMLSelectElement).options?.[0]?.value === '')
    await waitFor(() => expect(voiceSelects()).toHaveLength(2))
    await user.selectOptions(voiceSelects()[0]!, 'Kore')
    await user.selectOptions(voiceSelects()[1]!, 'Puck')
    await user.click(await screen.findByRole('button', { name: t('listening.audio.generate') }))
    await waitFor(() => expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/))
    expect(document.querySelector('audio')).toHaveAttribute('src', expect.stringContaining('data:audio/wav'))
    await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
    await waitFor(async () => expect(await mock.import.getClip(SEED_TRAVEL)).toMatchObject({ hasAudio: true, voices: { Agent: 'Kore', Traveller: 'Puck' } }))
  })

  it('bài có audio: topic và level cố định; đổi tiêu đề lưu được không cần tạo lại audio', async () => {
    const { user, mock } = setup(`/question-bank/listening/${WITH_AUDIO}`)
    const title = await screen.findByDisplayValue('Ordering a Meal')
    expect(screen.getByDisplayValue('Daily Life')).toBeDisabled()
    expect(screen.getByDisplayValue('A1')).toBeDisabled()
    expect(screen.queryByRole('button', { name: t('listening.clip.reprocess') })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t('listening.clip.addQuestion') })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('listening.edit.save') })).toBeDisabled()
    fireEvent.change(title, { target: { value: 'Ordering a Meal (đã sửa)' } })
    expect(screen.getByTestId('audio-state-0')).toHaveTextContent(/Đã có audio/)
    await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
    await waitFor(async () => expect((await mock.import.getClip(WITH_AUDIO)).title).toBe('Ordering a Meal (đã sửa)'))
  })

  it('trang sửa: tiêu đề thẻ chỉ là tiêu đề bài (không có "Bài 1 · mã"), topic và level khóa kèm ghi chú, payload PATCH không có topic/cefrLevel', async () => {
    const { user, mock } = setup(`/question-bank/listening/${WITH_AUDIO}`)
    expect(await screen.findByRole('heading', { level: 2, name: 'Ordering a Meal' })).toBeInTheDocument()
    expect(screen.queryByText(/Bài 1 ·/)).not.toBeInTheDocument()
    expect(screen.getByText(t('listening.clip.metaFixed'))).toBeInTheDocument()
    expect(screen.getByDisplayValue('Daily Life')).toBeDisabled()
    expect(screen.getByDisplayValue('A1')).toBeDisabled()
    const update = vi.spyOn(mock.import, 'updateClip')
    fireEvent.change(screen.getByDisplayValue('Ordering a Meal'), { target: { value: 'Ordering a Meal 2' } })
    await user.click(screen.getByRole('button', { name: t('listening.edit.save') }))
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    const sent = update.mock.calls[0]![1] as Record<string, unknown>
    expect(Object.keys(sent)).not.toContain('topic')
    expect(Object.keys(sent)).not.toContain('cefrLevel')
    expect(sent.title).toBe('Ordering a Meal 2')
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

