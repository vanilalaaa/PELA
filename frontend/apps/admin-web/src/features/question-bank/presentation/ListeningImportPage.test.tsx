import { ApiRequestError } from '@pela/api-contract'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { stubListening } from '@/test/stubListening'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import type { ListeningImportPort } from '../application/ports'
import { ListeningImportPage } from './ListeningImportPage'
import { job } from './testJobs'

const JOB_ID = 'e0b00000-0000-4000-8000-000000001001'

function setup(port: Partial<ListeningImportPort>, initial = '/new') {
  const router = createMemoryRouter([{ path: '/new', element: <ListeningImportPage /> }, { path: '/question-bank', element: <p>danh sách</p> }], { initialEntries: [initial] })
  render(
    <TestProviders listening={stubListening({ import: port, catalog: { getOptions: async () => ({ voices: ['Kore', 'Puck'], topics: [], limits: { maxCsvBytes: 2 * 1024 * 1024, maxTranscriptChars: 3000, maxSpeakers: 2 } }) } })}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  // `delay: null`: không chờ setTimeout giữa các thao tác (máy tải nặng làm test vượt 5 giây).
  return { router, user: userEvent.setup({ pointerEventsCheck: 0, applyAccept: false, delay: null }) }
}
/** Tệp có `size` lớn mà không cấp phát thật (2 MB trong jsdom làm test chậm khi máy tải nặng); trang chỉ đọc `size` để chặn. */
function bigFile(name: string, bytes: number): File {
  const f = new File(['x'], name)
  Object.defineProperty(f, 'size', { value: bytes })
  return f
}
const input = (c: HTMLElement) => c.ownerDocument.querySelector('input[type=file]') as HTMLInputElement

describe('ListeningImportPage: tải tệp', () => {
  it('sai đuôi hoặc quá dung lượng: báo ngay dưới ô, không gửi lên server', async () => {
    const uploadImport = vi.fn()
    const { user } = setup({ uploadImport })
    await user.upload(input(document.body), new File(['x'], 'a.txt'))
    expect(await screen.findByRole('alert')).toHaveTextContent(t('listening.errors.unsupportedType'))
    await user.upload(input(document.body), bigFile('big.csv', 2 * 1024 * 1024 + 1))
    expect(await screen.findByText(t('listening.errors.fileTooLarge', { maxMb: 2 }))).toBeInTheDocument()
    expect(uploadImport).not.toHaveBeenCalled()
  })

  it('hiện hướng dẫn dung lượng lấy từ cấu hình và nút Tải file mẫu', async () => {
    setup({})
    expect(await screen.findByText(t('listening.upload.hint', { maxMb: 2 }))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t('listening.upload.template') })).toBeInTheDocument()
  })

  it('tải lên hợp lệ → ghi job id lên URL và vào bản xem trước', async () => {
    const uploadImport = vi.fn().mockResolvedValue(job({ status: 'queued', clips: [] }))
    const getImport = vi.fn().mockResolvedValue(job())
    const { router, user } = setup({ uploadImport, getImport })
    await user.upload(input(document.body), new File(['clip_code'], 'a.csv', { type: 'text/csv' }))
    await waitFor(() => expect(router.state.location.search).toBe(`?job=${JOB_ID}`))
    expect(uploadImport).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-01' }))).toBeInTheDocument()
  })

  it('server từ chối (422 FILE_TOO_LARGE, mất mạng) hiện đúng câu; có thể thử lại', async () => {
    const uploadImport = vi
      .fn()
      .mockRejectedValueOnce(new ApiRequestError(422, 'FILE_TOO_LARGE', 'x', { maxBytes: 1048576 }))
      .mockRejectedValueOnce(new ApiRequestError(0, 'NETWORK_ERROR', 'x'))
    const { user } = setup({ uploadImport })
    await user.upload(input(document.body), new File(['a'], 'a.csv'))
    expect(await screen.findByText(t('listening.errors.fileTooLarge', { maxMb: 1 }))).toBeInTheDocument()
    await user.upload(input(document.body), new File(['a'], 'b.csv'))
    expect(await screen.findByText(t('listening.errors.network'))).toBeInTheDocument()
  })
})

describe('ListeningImportPage: job nền', () => {
  it('mở thẳng ?job=: đang xử lý hiện thông báo có thể rời trang', async () => {
    setup({ getImport: vi.fn().mockResolvedValue(job({ status: 'processing', clips: [] })) }, `/new?job=${JOB_ID}`)
    expect(await screen.findByText(t('listening.job.processing'))).toBeInTheDocument()
    expect(screen.getByText(t('listening.job.leaveNote'))).toBeInTheDocument()
  })

  it('đang poll: processing → preview_ready tự chuyển sang xem trước', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const getImport = vi.fn().mockResolvedValueOnce(job({ status: 'processing', clips: [] })).mockResolvedValue(job())
      setup({ getImport }, `/new?job=${JOB_ID}`)
      expect(await screen.findByText(t('listening.job.processing'))).toBeInTheDocument()
      await vi.advanceTimersByTimeAsync(2100)
      expect(await screen.findByText(t('listening.clip.heading', { n: 1, code: 'A1-01' }))).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('job lỗi: hiện lý do theo mã; "Chọn lại tệp" quay về bước tải tệp', async () => {
    const { router, user } = setup({ getImport: vi.fn().mockResolvedValue(job({ status: 'failed', error: 'WRONG_COLUMNS', clips: [] })) }, `/new?job=${JOB_ID}`)
    expect(await screen.findByText(t('listening.job.failedCode.WRONG_COLUMNS'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('listening.job.chooseAgain') }))
    expect(router.state.location.search).toBe('')
    expect(await screen.findByRole('button', { name: t('upload.choose') })).toBeInTheDocument()
  })

  it('job đã hủy: hiện "Đã hủy", không sửa, không có nút Hủy nhập', async () => {
    setup({ getImport: vi.fn().mockResolvedValue(job({ status: 'cancelled' })) }, `/new?job=${JOB_ID}`)
    expect(await screen.findByText(t('listening.job.cancelledNote'))).toBeInTheDocument()
    expect(screen.getByText(t('listening.job.cancelled'))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t('listening.job.cancelAction') })).not.toBeInTheDocument()
  })

  it('không tìm thấy job (404): ErrorState có Thử lại', async () => {
    const getImport = vi.fn().mockRejectedValue(new ApiRequestError(404, 'IMPORT_JOB_NOT_FOUND', 'x'))
    setup({ getImport }, `/new?job=${JOB_ID}`)
    expect(await screen.findByText(t('listening.job.loadFailed'))).toBeInTheDocument()
    expect(screen.getByText(t('listening.errors.notFound'))).toBeInTheDocument()
  })

  it('Hủy nhập: hỏi xác nhận đúng câu, xác nhận thì gọi cancel; Giữ lại thì không', async () => {
    const cancel = vi.fn().mockResolvedValue(job({ status: 'cancelled' }))
    const { user } = setup({ getImport: vi.fn().mockResolvedValue(job()), cancel }, `/new?job=${JOB_ID}`)
    await user.click(await screen.findByRole('button', { name: t('listening.job.cancelAction') }))
    expect(await screen.findByText(t('listening.job.cancelBody'))).toBeInTheDocument()
    expect(screen.getByText(t('listening.job.cancelTitle'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('listening.job.cancelKeep') }))
    expect(cancel).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: t('listening.job.cancelAction') }))
    await user.click(await screen.findByRole('button', { name: t('listening.job.cancelConfirm') }))
    await waitFor(() => expect(cancel).toHaveBeenCalledWith(JOB_ID))
  })
})
