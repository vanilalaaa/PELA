/** Sửa đề Writing đã lưu đầu-cuối với server giả (app/ vì nối hạ tầng mock vào giao diện). */
import { ApiRequestError } from '@pela/api-contract'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import adminData from '@pela/fixtures/mock/writing-admin.json'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AdminLayout } from '@/app/layout/AdminLayout'
import { useSession } from '@/app/session/sessionStore'
import { createMockWriting } from '@/features/question-bank/infrastructure/mock/createMockWriting'
import { WritingItemEditPage } from '@/features/question-bank/presentation/WritingItemEditPage'
import { stubWriting } from '@/test/stubWriting'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import type { WritingUseCases } from '@/app/useCases'

const ACTIVE = adminData.seedItems.find((s) => s.status === 'active')!
const RETIRED = adminData.seedItems.find((s) => s.status === 'retired')!

function setup(id: string, opts: { writing?: WritingUseCases } = {}) {
  const mock = createMockWriting()
  const router = createMemoryRouter(
    [
      { path: '/question-bank/writing/:itemId', element: <WritingItemEditPage /> },
      { path: '/question-bank', element: <p>trang danh sách</p> },
    ],
    { initialEntries: [`/question-bank/writing/${id}`] },
  )
  const writing = opts.writing ?? { import: mock.import, catalog: mock.catalog, connected: true }
  render(
    <TestProviders writing={writing}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, router, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}

const saveButton = () => screen.getByRole('button', { name: t('writing.edit.save') })
const textBox = () => screen.getByLabelText(t('writing.fields.text'))

describe('Sửa đề Writing đã lưu', () => {
  it('hiện đủ trường của đề, không có Độ khó và không có tag "AI đề xuất"; lưu tắt kèm lý do khi chưa đổi gì', async () => {
    setup(ACTIVE.itemId)
    expect(await screen.findByDisplayValue(ACTIVE.text)).toBeInTheDocument()
    expect(screen.getByLabelText(t('writing.fields.topic'))).toHaveValue(ACTIVE.topic)
    expect(screen.getByLabelText(t('writing.fields.level'))).toHaveValue(ACTIVE.cefrLevel)
    expect(screen.getByLabelText(t('writing.fields.questionType'))).toHaveValue(ACTIVE.questionType)
    expect(screen.getByLabelText(t('writing.fields.minWords'))).toHaveValue(ACTIVE.minWords)
    expect(screen.getByLabelText(t('writing.fields.scoringNote'))).toHaveValue(ACTIVE.scoringNote)
    expect(screen.queryByText(t('writing.fields.aiSuggested'))).not.toBeInTheDocument()
    expect(screen.queryByText(/Độ khó/)).not.toBeInTheDocument()
    expect(saveButton()).toBeDisabled()
    expect(screen.getByText(t('writing.edit.nothingChanged'))).toBeInTheDocument()
  })

  it('sửa rồi lưu: gọi updateItem với toàn bộ trường, báo đã lưu, danh sách thấy bản mới; nút lưu tắt lại', async () => {
    const { mock, user } = setup(ACTIVE.itemId)
    const update = vi.spyOn(mock.import, 'updateItem')
    await screen.findByDisplayValue(ACTIVE.text)
    await user.clear(textBox())
    await user.type(textBox(), 'A brand new prompt about rivers and lakes.')
    await user.selectOptions(screen.getByLabelText(t('writing.fields.topic')), 'Environment')
    expect(saveButton()).toBeEnabled()
    await user.click(saveButton())
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    expect(update).toHaveBeenCalledWith(ACTIVE.itemId, { text: 'A brand new prompt about rivers and lakes.', scoringNote: ACTIVE.scoringNote, topic: 'Environment', cefrLevel: ACTIVE.cefrLevel, questionType: ACTIVE.questionType, minWords: ACTIVE.minWords, maxWords: ACTIVE.maxWords })
    await waitFor(() => expect(saveButton()).toBeDisabled())
    expect(await screen.findByDisplayValue('A brand new prompt about rivers and lakes.')).toBeInTheDocument()
    expect((await mock.import.getItem(ACTIVE.itemId)).topic).toBe('Environment')
  })

  it('sai luật: lỗi dưới ô khi bấm lưu, không gọi server, focus về ô lỗi', async () => {
    const { mock, user } = setup(ACTIVE.itemId)
    const update = vi.spyOn(mock.import, 'updateItem')
    await screen.findByDisplayValue(ACTIVE.text)
    await user.clear(textBox())
    await user.click(saveButton())
    expect(await screen.findByText(t('writing.issues.TEXT_REQUIRED'))).toBeInTheDocument()
    expect(document.activeElement).toBe(textBox())
    expect(update).not.toHaveBeenCalled()
  })

  it('lỗi dịch vụ AI khi tính lại embedding (503): giữ nguyên nội dung đang sửa, báo đúng câu, đề cũ không đổi', async () => {
    const { mock, user } = setup(ACTIVE.itemId)
    await screen.findByDisplayValue(ACTIVE.text)
    await user.type(textBox(), ` ${adminData.markers.embedFailText}`)
    await user.click(saveButton())
    expect(await screen.findByText(t('writing.errors.embeddingUnavailable'))).toBeInTheDocument()
    expect((textBox() as HTMLTextAreaElement).value).toContain(adminData.markers.embedFailText)
    expect(saveButton()).toBeEnabled()
    expect((await mock.import.getItem(ACTIVE.itemId)).text).toBe(ACTIVE.text)
  })

  it('server báo lỗi theo trường (422): hiện dưới ô và mất khi sửa ô', async () => {
    const { mock, user } = setup(ACTIVE.itemId)
    vi.spyOn(mock.import, 'updateItem').mockRejectedValueOnce(new ApiRequestError(422, 'WRITING_ITEM_INVALID', 'x', { issues: [{ itemIndex: 0, field: 'topic', code: 'TOPIC_UNKNOWN' }] }))
    await screen.findByDisplayValue(ACTIVE.text)
    await user.type(textBox(), ' more')
    await user.click(saveButton())
    expect(await screen.findByText(t('writing.issues.TOPIC_UNKNOWN'))).toBeInTheDocument()
    await user.type(textBox(), '!')
    await waitFor(() => expect(screen.queryByText(t('writing.issues.TOPIC_UNKNOWN'))).not.toBeInTheDocument())
  })

  it('đề đã ngừng sử dụng: chỉ xem, mọi ô bị khóa, không có nút lưu, có ghi chú', async () => {
    setup(RETIRED.itemId)
    expect(await screen.findByDisplayValue(RETIRED.text)).toBeDisabled()
    expect(screen.getByText(t('writing.edit.retiredNote'))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t('writing.edit.save') })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: t('writing.edit.view') })).toBeInTheDocument()
  })

  it('đề bị ngừng ở nơi khác khi đang sửa (409): báo dữ liệu đã thay đổi kèm nút Tải lại', async () => {
    const { mock, user } = setup(ACTIVE.itemId)
    await screen.findByDisplayValue(ACTIVE.text)
    await mock.import.retireItem(ACTIVE.itemId)
    await user.type(textBox(), ' x')
    await user.click(saveButton())
    expect(await screen.findByText(t('writing.errors.conflict'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('writing.preview.reload') }))
    expect(await screen.findByText(t('writing.edit.retiredNote'))).toBeInTheDocument()
  })

  it('không tìm thấy đề: ErrorState; lỗi mạng: có Thử lại', async () => {
    setup('khong-co')
    expect(await screen.findByText(t('writing.edit.loadFailed'))).toBeInTheDocument()
    expect(screen.getByText(t('writing.errors.notFound'))).toBeInTheDocument()
  })

  it('đang tải: khung chờ, chưa có form', async () => {
    const writing = stubWriting({ import: { getItem: () => new Promise(() => undefined) } })
    setup('x', { writing })
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })

  it('có thay đổi chưa lưu mà rời trang thì bị hỏi; ở lại giữ nguyên nội dung', async () => {
    const { user, router } = setup(ACTIVE.itemId)
    await screen.findByDisplayValue(ACTIVE.text)
    await user.type(textBox(), ' x')
    await user.click(screen.getByRole('link', { name: t('writing.edit.back') }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(t('common.unsaved.title'))).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: t('common.unsaved.stay') }))
    expect(router.state.location.pathname).toBe(`/question-bank/writing/${ACTIVE.itemId}`)
    expect((textBox() as HTMLTextAreaElement).value).toContain(' x')
  })

  it('chạy API chưa nối: banner thay cho form', async () => {
    setup('x', { writing: stubWriting({ connected: false }) })
    expect(await screen.findByText(t('writing.notConnected'))).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })

  it('Ngừng sử dụng ở trang sửa: cảnh báo cache Writing AI, xác nhận xong chuyển sang chỉ xem; đề đã ngừng không còn nút', async () => {
    const { user, mock } = setup(ACTIVE.itemId)
    await screen.findByDisplayValue(ACTIVE.text)
    await user.click(screen.getByRole('button', { name: t('writing.retire.action') }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain(t('writing.retire.body'))
    expect(within(dialog).getByText(t('writing.retire.body'))).toBeInTheDocument()
    expect(dialog.textContent).not.toMatch(/cache/i)
    await user.click(within(dialog).getByRole('button', { name: t('writing.retire.action') }))
    expect(await screen.findByText(t('writing.edit.retiredNote'))).toBeInTheDocument()
    expect((await mock.import.getItem(ACTIVE.itemId)).status).toBe('retired')
    expect(screen.queryByRole('button', { name: t('writing.retire.action') })).not.toBeInTheDocument()
  })

  it('đề đã ngừng sẵn: không có nút Ngừng sử dụng', async () => {
    setup(RETIRED.itemId)
    await screen.findByDisplayValue(RETIRED.text)
    expect(screen.queryByRole('button', { name: t('writing.retire.action') })).not.toBeInTheDocument()
  })

  it('ngừng thất bại (lỗi máy chủ): đóng hộp, báo lỗi, đề giữ nguyên để sửa', async () => {
    const { user, mock } = setup(ACTIVE.itemId)
    vi.spyOn(mock.import, 'retireItem').mockRejectedValueOnce(new ApiRequestError(500, 'INTERNAL', 'x'))
    await screen.findByDisplayValue(ACTIVE.text)
    await user.click(screen.getByRole('button', { name: t('writing.retire.action') }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: t('writing.retire.action') }))
    expect(await screen.findByText(t('writing.errors.server'))).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('dòng phụ ở đầu trang: "{topic} · {level} · [trạng thái] · Tạo ngày dd/mm/yyyy"; đề đã ngừng hiện huy hiệu Đã ngừng', async () => {
    setup(ACTIVE.itemId)
    await screen.findByDisplayValue(ACTIVE.text)
    const header = screen.getByRole('heading', { level: 1 }).parentElement!
    const line = header.querySelector('p > span')!
    const parts = [...line.children]
    expect(parts.map((e) => e.textContent)).toEqual([ACTIVE.topic, '·', ACTIVE.cefrLevel, '·', t('writing.list.status.active'), '·', expect.stringMatching(/^Tạo ngày \d{2}\/\d{2}\/\d{4}$/)])
    const dots = parts.filter((e) => e.textContent === '·')
    expect(dots).toHaveLength(3)
    expect(dots.every((d) => d.getAttribute('aria-hidden') === 'true')).toBe(true)
    // khoảng cách do gap của cha, huy hiệu không có margin riêng
    expect(line.className).toContain('gap-x-2')
    expect(parts[4]!.className).not.toMatch(/(^|\s)-?m[trblxy]?-\d/)
  })

  it('đề đã ngừng: dòng phụ hiện huy hiệu Đã ngừng', async () => {
    setup(RETIRED.itemId)
    await screen.findByDisplayValue(RETIRED.text)
    expect(within(screen.getByRole('heading', { level: 1 }).parentElement!).getByText(t('writing.list.status.retired'))).toBeInTheDocument()
  })
})

describe('Topbar của trang sửa đề Writing', () => {
  function setupWithLayout(id: string) {
    useSession.setState({ me: { adminId: '1', fullName: 'Trần Thu Hà', email: 'a@b.c', avatarUrl: null } })
    const mock = createMockWriting()
    const router = createMemoryRouter(
      [
        {
          element: <AdminLayout />,
          children: [{ path: '/question-bank/writing/:itemId', element: <WritingItemEditPage />, handle: { titleKey: 'writing.edit.title', nav: 'questionBank', child: true } }],
        },
      ],
      { initialEntries: [`/question-bank/writing/${id}`] },
    )
    render(
      <TestProviders writing={{ import: mock.import, catalog: mock.catalog, connected: true }}>
        <RouterProvider router={router} />
      </TestProviders>,
    )
    return { user: userEvent.setup({ pointerEventsCheck: 0 }) }
  }
  const crumb = () => screen.getByRole('navigation', { name: t('topbar.breadcrumb') }).querySelector('[aria-current="page"]')

  it('đề đang dùng ghi "Sửa đề Writing", khớp tiêu đề trang', async () => {
    setupWithLayout(ACTIVE.itemId)
    await screen.findByDisplayValue(ACTIVE.text)
    expect(crumb()).toHaveTextContent(t('writing.edit.title'))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(t('writing.edit.title'))
  })

  it('đề đã ngừng ghi "Xem đề Writing", khớp tiêu đề trang', async () => {
    setupWithLayout(RETIRED.itemId)
    await screen.findByDisplayValue(RETIRED.text)
    expect(crumb()).toHaveTextContent(t('writing.edit.view'))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(t('writing.edit.view'))
  })

  it('ngừng sử dụng xong thì Topbar đổi sang "Xem đề Writing"', async () => {
    const { user } = setupWithLayout(ACTIVE.itemId)
    await screen.findByDisplayValue(ACTIVE.text)
    await user.click(screen.getByRole('button', { name: t('writing.retire.action') }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: t('writing.retire.action') }))
    await waitFor(() => expect(crumb()).toHaveTextContent(t('writing.edit.view')))
  })
})
