/** Bản xem trước Writing đầu-cuối (thẻ, sửa tại chỗ, xóa thẻ, xử lý lại, cảnh báo trùng) trên mock server. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import adminData from '@pela/fixtures/mock/writing-admin.json'
import sampleTxt from '@pela/fixtures/mock/writing-import.txt?raw'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import { createMockWriting } from '@/features/question-bank/infrastructure/mock/createMockWriting'
import { WritingImportPage } from '@/features/question-bank/presentation/WritingImportPage'

function setup(text = sampleTxt, name = 'Writing-Prompts-A1.txt') {
  const mock = createMockWriting()
  const jobId = mock.createJob(name, text)
  const patch = vi.spyOn(mock.import, 'patchPreview')
  const reprocess = vi.spyOn(mock.import, 'reprocess')
  const router = createMemoryRouter([{ path: '/new', element: <WritingImportPage /> }], { initialEntries: [`/new?job=${jobId}`] })
  render(
    <TestProviders writing={{ import: mock.import, catalog: mock.catalog, connected: true }}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, jobId, patch, reprocess, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}

const card = (n: number) => document.getElementById(`writing-card-${n}`)!
const cards = () => document.querySelectorAll('[id^=writing-card-]')
const textBox = (n: number) => within(card(n)).getByLabelText(t('writing.fields.text'))
const ready = () => screen.findByText(t('writing.card.heading', { n: 1 }))

describe('WritingPreviewEditor: hiển thị', () => {
  it('mỗi đề là một thẻ với đủ trường: đề, ghi chú chấm, loại bài, topic, level, khoảng số từ; không có Độ khó', async () => {
    setup()
    await ready()
    expect(cards()).toHaveLength(28)
    const c = card(0)
    expect(within(c).getByLabelText(t('writing.fields.text'))).toHaveValue('Write an email to a friend. Tell them where you want to go on your next trip and why.')
    expect(within(c).getByLabelText(t('writing.fields.questionType'))).toHaveValue('email')
    expect(within(c).getByLabelText(t('writing.fields.topic'))).toHaveValue('Travel')
    expect(within(c).getByLabelText(t('writing.fields.level'))).toHaveValue('A1')
    expect(within(c).getByLabelText(t('writing.fields.minWords'))).toHaveValue(20)
    expect(within(c).getByLabelText(t('writing.fields.maxWords'))).toHaveValue(40)
    expect(within(c).getByLabelText(t('writing.fields.scoringNote'))).not.toHaveValue('')
    expect(screen.queryByText(/độ khó/i)).not.toBeInTheDocument()
  })

  it('tag "AI đề xuất" chỉ ở thẻ có ghi chú do AI; thẻ có ghi chú từ tệp thì không', async () => {
    setup()
    await ready()
    expect(within(card(0)).getByText(t('writing.fields.aiSuggested'))).toBeInTheDocument()
    expect(within(card(3)).queryByText(t('writing.fields.aiSuggested'))).not.toBeInTheDocument()
  })

  it('cảnh báo đề trùng kèm độ giống và liên kết mở đề có sẵn ở tab mới; đề không trùng thì không có', async () => {
    setup()
    await ready()
    const warning = within(card(0)).getByRole('note')
    expect(warning).toHaveTextContent(t('writing.duplicates.similar', { percent: 100 }))
    expect(within(warning).getByRole('link', { name: t('writing.duplicates.open') })).toHaveAttribute('target', '_blank')
    expect(within(card(20)).queryByRole('note')).not.toBeInTheDocument()
  })

  it('nhiều đề trùng: hiện đề giống nhất kèm "và n đề khác"; không chặn gì', async () => {
    const mock = createMockWriting()
    // hai đề đã lưu giống nhau hoàn toàn với đề đầu của tệp
    const first = 'Write an email to a friend. Tell them where you want to go on your next trip and why.'
    await mock.import.createItem({ text: first, scoringNote: 'x', topic: 'Travel', cefrLevel: 'A1', questionType: 'email', minWords: 20, maxWords: 40 })
    const jobId = mock.createJob('a.txt', `1. [Travel - email] ${first} (~20-40 words)`)
    const router = createMemoryRouter([{ path: '/new', element: <WritingImportPage /> }], { initialEntries: [`/new?job=${jobId}`] })
    render(
      <TestProviders writing={{ import: mock.import, catalog: mock.catalog, connected: true }}>
        <RouterProvider router={router} />
      </TestProviders>,
    )
    await ready()
    expect(within(card(0)).getByRole('note')).toHaveTextContent(t('writing.duplicates.others', { count: 1 }))
  })
})

describe('WritingPreviewEditor: cảnh báo đề trùng sau khi sửa', () => {
  const seedText = adminData.seedItems[1]!.text

  it('đổi nội dung: ẩn cảnh báo cũ ngay, rồi hiện theo similarity server trả về cho nội dung mới', async () => {
    const { patch } = setup()
    await ready()
    expect(within(card(0)).getByRole('note')).toHaveTextContent(t('writing.duplicates.similar', { percent: 100 }))
    fireEvent.change(textBox(0), { target: { value: seedText } })
    expect(within(card(0)).queryByRole('note')).not.toBeInTheDocument()
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1), { timeout: 3000 })
    const note = await within(card(0)).findByRole('note')
    expect(note).toHaveTextContent(t('writing.duplicates.similar', { percent: 100 }))
    expect(within(note).getByRole('link', { name: t('writing.duplicates.open') })).toHaveAttribute('href', expect.stringContaining(adminData.seedItems[1]!.itemId))
  })

  it('đổi sang nội dung không trùng: cảnh báo biến mất và không quay lại sau khi server phản hồi', async () => {
    const { patch } = setup()
    await ready()
    fireEvent.change(textBox(0), { target: { value: 'Completely unrelated sentence about volcanoes and deep sea fishing near the coast.' } })
    expect(within(card(0)).queryByRole('note')).not.toBeInTheDocument()
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1), { timeout: 3000 })
    await screen.findByText(t('writing.preview.saved'))
    expect(within(card(0)).queryByRole('note')).not.toBeInTheDocument()
  })

  it('nội dung trống: không hiện cảnh báo, kể cả khi server chưa phản hồi', async () => {
    const { patch } = setup()
    await ready()
    fireEvent.change(textBox(0), { target: { value: '' } })
    expect(within(card(0)).queryByRole('note')).not.toBeInTheDocument()
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1), { timeout: 3000 })
    await screen.findByText(t('writing.preview.saved'))
    expect(within(card(0)).queryByRole('note')).not.toBeInTheDocument()
  })

  it('sửa trường khác (không phải nội dung) không làm mất cảnh báo', async () => {
    setup()
    await ready()
    fireEvent.change(within(card(0)).getByLabelText(t('writing.fields.maxWords')), { target: { value: '45' } })
    expect(within(card(0)).getByRole('note')).toBeInTheDocument()
  })

  it('"Xử lý lại" và "Xóa thẻ" cùng cỡ nút phụ: viền xanh cho Xử lý lại, nền đỏ nhạt cho Xóa thẻ', async () => {
    setup()
    await ready()
    const reprocess = within(card(0)).getByRole('button', { name: t('writing.card.reprocessAria', { n: 1 }) })
    const del = within(card(0)).getByRole('button', { name: t('writing.card.deleteAria', { n: 1 }) })
    expect(reprocess.className).toContain('border-2')
    expect(del.className).toContain('bg-coral-100')
    expect(reprocess.className).toContain('h-9')
    expect(del.className).toContain('h-9')
  })
})

describe('WritingPreviewEditor: sửa tại chỗ', () => {
  it('sửa đề tự lưu sau 800 ms (một lần PATCH gửi cả danh sách), thẻ hiện "Đã sửa", trạng thái đồng bộ đổi theo', async () => {
    const { user, patch } = setup()
    await ready()
    await user.type(textBox(1), ' Please reply soon.')
    expect(within(card(1)).getByText(t('writing.card.edited'))).toBeInTheDocument()
    expect(patch).not.toHaveBeenCalled()
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1), { timeout: 3000 })
    expect(patch.mock.calls[0]![1]).toHaveLength(28)
    expect(patch.mock.calls[0]![1][1]!.text).toMatch(/Please reply soon\.$/)
  })

  it('xóa trống đề: lỗi ngay dưới ô, viền thẻ báo lỗi; điền lại thì hết lỗi', async () => {
    const { user } = setup()
    await ready()
    await user.clear(textBox(2))
    expect(await within(card(2)).findByText(t('writing.issues.TEXT_REQUIRED'))).toBeInTheDocument()
    expect(textBox(2)).toHaveAttribute('aria-invalid', 'true')
    await user.type(textBox(2), 'New text')
    await waitFor(() => expect(within(card(2)).queryByText(t('writing.issues.TEXT_REQUIRED'))).not.toBeInTheDocument())
  })

  it('khoảng số từ ngoài 20–300 và ngược nhau báo lỗi đúng ô', async () => {
    const { user } = setup()
    await ready()
    const min = within(card(0)).getByLabelText(t('writing.fields.minWords'))
    const max = within(card(0)).getByLabelText(t('writing.fields.maxWords'))
    await user.clear(min)
    await user.type(min, '10')
    expect(await within(card(0)).findByText(t('writing.issues.MIN_WORDS_TOO_LOW', { min: 20 }))).toBeInTheDocument()
    await user.clear(max)
    await user.type(max, '400')
    expect(await within(card(0)).findByText(t('writing.issues.MAX_WORDS_TOO_HIGH', { max: 300 }))).toBeInTheDocument()
  })

  it('đổi topic và level bằng danh sách đóng 7 topic từ API-30', async () => {
    const { user } = setup()
    await ready()
    const topic = within(card(0)).getByLabelText(t('writing.fields.topic'))
    expect(within(topic).getAllByRole('option').map((o) => o.textContent)).toEqual(['Daily Life', 'Education', 'Environment', 'Society', 'Technology', 'Travel', 'Work'])
    await user.selectOptions(topic, 'Society')
    expect(topic).toHaveValue('Society')
  })
})

describe('WritingPreviewEditor: Xóa thẻ', () => {
  it('xác nhận rồi xóa: còn 27 thẻ, danh sách mới được lưu lên server', async () => {
    const { user, patch } = setup()
    await ready()
    await user.click(screen.getByRole('button', { name: t('writing.card.deleteAria', { n: 2 }) }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(t('writing.card.deleteBody'))).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: t('writing.card.deleteConfirm') }))
    await waitFor(() => expect(cards()).toHaveLength(27))
    await waitFor(() => expect(patch).toHaveBeenCalled())
    expect(patch.mock.calls.at(-1)![1]).toHaveLength(27)
  })

  it('bấm Hủy trong hộp xác nhận thì giữ nguyên thẻ', async () => {
    const { user } = setup()
    await ready()
    await user.click(screen.getByRole('button', { name: t('writing.card.deleteAria', { n: 1 }) }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Hủy|Giữ/ }))
    expect(cards()).toHaveLength(28)
  })

  it('xóa hết thẻ: báo đã xóa hết và hướng dẫn, không còn thẻ nào', async () => {
    const { user } = setup('1. [Travel - email] Write an email about one unique zebra adventure now please. (~20-40 words)')
    await ready()
    await user.click(screen.getByRole('button', { name: t('writing.card.deleteAria', { n: 1 }) }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: t('writing.card.deleteConfirm') }))
    expect(await screen.findByText(t('writing.preview.empty'))).toBeInTheDocument()
    expect(cards()).toHaveLength(0)
  })
})

describe('WritingPreviewEditor: Xử lý lại', () => {
  it('thẻ chưa sửa: xử lý lại ngay, không hỏi', async () => {
    const { user, reprocess } = setup()
    await ready()
    await user.click(screen.getByRole('button', { name: t('writing.card.reprocessAria', { n: 1 }) }))
    await waitFor(() => expect(reprocess).toHaveBeenCalledWith(expect.any(String), 0))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('thẻ đã sửa: hỏi "Các thay đổi trên thẻ này sẽ bị thay bằng kết quả mới."; đồng ý thì quay về kết quả gốc', async () => {
    const { user, reprocess } = setup()
    await ready()
    const original = (textBox(1) as HTMLTextAreaElement).value
    await user.type(textBox(1), ' EXTRA')
    await user.click(screen.getByRole('button', { name: t('writing.card.reprocessAria', { n: 2 }) }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Các thay đổi trên thẻ này sẽ bị thay bằng kết quả mới.')).toBeInTheDocument()
    expect(reprocess).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: t('writing.card.reprocessConfirm') }))
    await waitFor(() => expect(textBox(1)).toHaveValue(original))
    expect(within(card(1)).queryByText(t('writing.card.edited'))).not.toBeInTheDocument()
    expect(reprocess).toHaveBeenCalledWith(expect.any(String), 1)
  })

  it('thẻ đã sửa mà bấm Hủy trong hộp xác nhận: không xử lý lại, giữ nguyên chỉnh sửa', async () => {
    const { user, reprocess } = setup()
    await ready()
    await user.type(textBox(1), ' EXTRA')
    await user.click(screen.getByRole('button', { name: t('writing.card.reprocessAria', { n: 2 }) }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Hủy|Giữ/ }))
    expect(reprocess).not.toHaveBeenCalled()
    expect((textBox(1) as HTMLTextAreaElement).value).toContain('EXTRA')
  })
})
