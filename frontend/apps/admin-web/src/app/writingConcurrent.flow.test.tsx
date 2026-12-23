/** Bản xem trước Writing khi Admin khác sửa cùng job, và khi xử lý lại từng thẻ (review PR #47). */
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
})
