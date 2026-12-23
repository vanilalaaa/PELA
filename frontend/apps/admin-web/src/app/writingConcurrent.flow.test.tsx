/** Bản xem trước Writing khi Admin khác sửa cùng job, và khi xử lý lại từng thẻ (review PR #47). */
import { ApiRequestError } from '@pela/api-contract'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import sampleTxt from '@pela/fixtures/mock/writing-import.txt?raw'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import { createMockWriting } from '@/features/question-bank/infrastructure/mock/createMockWriting'
import { WritingImportPage } from '@/features/question-bank/presentation/WritingImportPage'

function setup(name: string, text = sampleTxt) {
  const mock = createMockWriting()
  const jobId = mock.createJob(name, text)
  const patch = vi.spyOn(mock.import, 'patchPreview')
  const router = createMemoryRouter([{ path: '/new', element: <WritingImportPage /> }], { initialEntries: [`/new?job=${jobId}`] })
  render(
    <TestProviders writing={{ import: mock.import, catalog: mock.catalog }}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { mock, jobId, patch, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}

const card = (n: number) => document.getElementById(`writing-card-${n}`)!
const textBox = (n: number) => within(card(n)).getByLabelText(t('writing.fields.text'))
const ready = () => screen.findByText(t('writing.card.heading', { n: 1 }))
const saveButton = () => screen.getByRole('button', { name: t('writing.save.action') })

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
