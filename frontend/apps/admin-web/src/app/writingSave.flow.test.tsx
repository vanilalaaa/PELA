/** Kiểm tra, lưu và lỗi embedding của bản xem trước Writing, trên mock server. */
import { ApiRequestError } from '@pela/api-contract'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import sampleTxt from '@pela/fixtures/mock/writing-import.txt?raw'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import { createMockWriting } from '@/features/question-bank/infrastructure/mock/createMockWriting'
import { WritingImportPage } from '@/features/question-bank/presentation/WritingImportPage'

const THREE = sampleTxt.split(/\r?\n/).filter((l) => /^\d+\./.test(l)).slice(14, 17).join('\n')

function setup(opts: { text?: string; name?: string } = {}) {
  const mock = createMockWriting()
  const jobId = mock.createJob(opts.name ?? 'a.txt', opts.text ?? THREE)
  const save = vi.spyOn(mock.import, 'save')
  const router = createMemoryRouter(
    [
      { path: '/new', element: <WritingImportPage /> },
      { path: '/question-bank', element: <p>trang danh sách</p> },
    ],
    { initialEntries: [`/new?job=${jobId}`] },
  )
  render(
    <TestProviders writing={{ import: mock.import, catalog: mock.catalog, connected: true }}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, jobId, router, save, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}

const card = (n: number) => document.getElementById(`writing-card-${n}`)!
const saveButton = () => screen.getByRole('button', { name: t('writing.save.action') })
const saveBar = () => screen.getByTestId('save-bar')
const ready = () => screen.findByText(t('writing.card.heading', { n: 1 }))
const allQuery = { q: '', topic: null, cefrLevel: null, questionType: null, status: null, sort: null, page: 1, pageSize: 100 } as const

describe('Writing: bảng lỗi và thanh lưu', () => {
  it('hết lỗi: Lưu vào kho bật và không có lý do; bước 3 sáng', async () => {
    setup()
    await ready()
    expect(saveButton()).toBeEnabled()
    expect(screen.queryByRole('region', { name: /lỗi cần sửa/ })).not.toBeInTheDocument()
    const steps = screen.getByRole('list', { name: t('writing.steps.label') })
    expect(within(steps).getByText(t('writing.steps.save')).closest('li')).toHaveAttribute('aria-current', 'step')
  })

  it('thẻ thiếu trường: lỗi dưới ô, bảng lỗi và thanh lưu cùng một số, nút tắt kèm lý do', async () => {
    const { user } = setup()
    await ready()
    await user.clear(within(card(1)).getByLabelText(t('writing.fields.text')))
    await user.clear(within(card(1)).getByLabelText(t('writing.fields.scoringNote')))
    const panel = await screen.findByRole('region', { name: t('writing.issues.title', { count: 2 }) })
    expect(within(panel).getAllByRole('button')).toHaveLength(2)
    expect(within(card(1)).getByText(t('writing.issues.TEXT_REQUIRED'))).toBeInTheDocument()
    expect(within(card(1)).getByText(t('writing.issues.SCORING_NOTE_REQUIRED'))).toBeInTheDocument()
    expect(within(saveBar()).getByText(t('writing.save.blocked.issues', { count: 2 }))).toBeInTheDocument()
    expect(saveButton()).toBeDisabled()
    expect(within(card(0)).queryByText(t('writing.issues.TEXT_REQUIRED'))).not.toBeInTheDocument()
  })

  it('bấm một lỗi trong bảng chuyển focus tới đúng ô của đúng thẻ', async () => {
    const { user } = setup()
    await ready()
    await user.clear(within(card(2)).getByLabelText(t('writing.fields.scoringNote')))
    const panel = await screen.findByRole('region', { name: /lỗi cần sửa/ })
    const button = within(panel).getByRole('button')
    expect(button).toHaveTextContent(t('writing.issues.where', { n: 3, field: t('writing.fields.scoringNote') }))
    await user.click(button)
    expect(document.activeElement).toBe(within(card(2)).getByLabelText(t('writing.fields.scoringNote')))
  })

  it('đang đồng bộ thay đổi: nút lưu tắt và ghi "Đang lưu thay đổi…"; xong thì bật lại', async () => {
    const { user } = setup()
    await ready()
    await user.type(within(card(0)).getByLabelText(t('writing.fields.text')), '!')
    expect(within(saveBar()).getByText(t('writing.save.blocked.saving'))).toBeInTheDocument()
    expect(saveButton()).toBeDisabled()
    await waitFor(() => expect(saveButton()).toBeEnabled(), { timeout: 4000 })
  })

  it('xóa hết thẻ: lưu tắt kèm lý do "Chưa có đề nào để lưu"', async () => {
    const { user } = setup({ text: THREE.split('\n')[0] })
    await ready()
    await user.click(screen.getByRole('button', { name: t('writing.card.deleteAria', { n: 1 }) }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: t('writing.card.deleteConfirm') }))
    await waitFor(() => expect(within(saveBar()).getByText(t('writing.save.blocked.noItems'))).toBeInTheDocument())
    expect(saveButton()).toBeDisabled()
  })
})

describe('Writing: lưu vào kho', () => {
  it('lưu thành công: tạo đề active, job saved, quay về danh sách lọc theo topic và level khi cùng nhóm', async () => {
    const { mock, user, router, save } = setup()
    await ready()
    const before = (await mock.catalog.listItems(allQuery)).total
    await user.click(saveButton())
    await waitFor(() => expect(router.state.location.pathname).toBe('/question-bank'))
    expect(save).toHaveBeenCalledTimes(1)
    expect((await mock.catalog.listItems(allQuery)).total).toBe(before + 3)
    expect(router.state.location.search).toContain('tab=writing')
  })

  it('nội dung đang sửa được lưu trước khi lưu vào kho (không mất thay đổi chưa đồng bộ)', async () => {
    const { mock, user, router } = setup()
    await ready()
    const box = within(card(0)).getByLabelText(t('writing.fields.text'))
    await user.clear(box)
    await user.type(box, 'Brand new prompt about zebras.')
    await user.click(await waitForEnabled())
    await waitFor(() => expect(router.state.location.pathname).toBe('/question-bank'))
    expect((await mock.catalog.listItems({ ...allQuery, q: 'zebras' })).total).toBe(1)
  })

  it('lỗi dịch vụ AI (503): giữ bản xem trước, báo đúng câu, nút lưu bấm lại được và lần sau thành công', async () => {
    const { mock, user, router, save } = setup({ name: 'embedfail.txt' })
    await ready()
    const before = (await mock.catalog.listItems(allQuery)).total
    await user.click(saveButton())
    expect(await screen.findByText('Chưa lưu được vì dịch vụ AI không phản hồi. Vui lòng thử lại.')).toBeInTheDocument()
    expect(document.querySelectorAll('[id^=writing-card-]')).toHaveLength(3)
    expect(router.state.location.pathname).toBe('/new')
    expect((await mock.catalog.listItems(allQuery)).total).toBe(before)
    expect(saveButton()).toBeEnabled()
    await user.click(saveButton())
    await waitFor(() => expect(router.state.location.pathname).toBe('/question-bank'))
    expect(save).toHaveBeenCalledTimes(2)
    expect((await mock.catalog.listItems(allQuery)).total).toBe(before + 3)
  })

  it('server báo lỗi theo thẻ (422): hiện dưới ô của thẻ đó và trong bảng lỗi; sửa ô thì lỗi server biến mất', async () => {
    const { mock, user } = setup()
    await ready()
    vi.spyOn(mock.import, 'save').mockRejectedValueOnce(new ApiRequestError(422, 'WRITING_ITEM_INVALID', 'x', { issues: [{ itemIndex: 1, field: 'topic', code: 'TOPIC_UNKNOWN' }] }))
    await user.click(saveButton())
    expect(await within(card(1)).findByText(t('writing.issues.TOPIC_UNKNOWN'))).toBeInTheDocument()
    expect(screen.getByText(t('writing.errors.itemInvalid', { count: 1 }))).toBeInTheDocument()
    expect(saveButton()).toBeDisabled()
    await user.type(within(card(1)).getByLabelText(t('writing.fields.text')), ' ')
    await waitFor(() => expect(within(card(1)).queryByText(t('writing.issues.TOPIC_UNKNOWN'))).not.toBeInTheDocument())
  })

  it('mất mạng khi lưu: báo lỗi mạng, giữ bản xem trước', async () => {
    const { mock, user } = setup()
    await ready()
    vi.spyOn(mock.import, 'save').mockRejectedValueOnce(new ApiRequestError(0, 'NETWORK_ERROR', 'x'))
    await user.click(saveButton())
    expect(await screen.findByText(t('writing.errors.network'))).toBeInTheDocument()
    expect(document.querySelectorAll('[id^=writing-card-]')).toHaveLength(3)
  })

  it('job đã lưu ở nơi khác (409): báo bản nhập không còn sửa được kèm nút Tải lại', async () => {
    const { mock, user } = setup()
    await ready()
    vi.spyOn(mock.import, 'save').mockRejectedValueOnce(new ApiRequestError(409, 'IMPORT_NOT_EDITABLE', 'x'))
    await user.click(saveButton())
    expect(await screen.findByText(t('writing.errors.notEditable'))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('writing.preview.reload') })).toBeInTheDocument()
  })
})

async function waitForEnabled() {
  await waitFor(() => expect(screen.getByRole('button', { name: t('writing.save.action') })).toBeEnabled(), { timeout: 4000 })
  return screen.getByRole('button', { name: t('writing.save.action') })
}
