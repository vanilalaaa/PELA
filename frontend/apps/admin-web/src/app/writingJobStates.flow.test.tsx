/** Trang nhập Writing: chữ đúng cho từng mã lỗi cả tệp và cho job đang chờ dịch vụ AI (review PR #47). */
import { render, screen } from '@testing-library/react'
import sampleTxt from '@pela/fixtures/mock/writing-import.txt?raw'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'
import { createMockWriting } from '@/features/question-bank/infrastructure/mock/createMockWriting'
import { WritingImportPage } from '@/features/question-bank/presentation/WritingImportPage'

function open(fileName: string) {
  const mock = createMockWriting()
  const jobId = mock.createJob(fileName, sampleTxt)
  const router = createMemoryRouter([{ path: '/new', element: <WritingImportPage /> }], { initialEntries: [`/new?job=${jobId}`] })
  render(
    <TestProviders writing={{ import: mock.import, catalog: mock.catalog }}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
}

describe('job lỗi cả tệp: câu theo mã', () => {
  it.each([
    ['Writing-extractfail.txt', 'EXTRACTION_FAILED'],
    ['Writing-extractblocked.txt', 'EXTRACTION_BLOCKED'],
    ['Writing-noprompts.txt', 'NO_PROMPTS'],
    ['Writing-unsupportedfile.txt', 'UNSUPPORTED_FILE_TYPE'],
  ])('%s → %s', async (fileName, code) => {
    open(fileName)
    expect(await screen.findByText(t('writing.job.failedTitle'))).toBeInTheDocument()
    expect(screen.getByText(t(`writing.job.failedCode.${code}`))).toBeInTheDocument()
    expect(screen.queryByText(t('writing.job.failedCode.default'))).not.toBeInTheDocument()
  })
})

describe('job chờ dịch vụ AI: nói rõ phải chờ bao lâu', () => {
  it.each([
    ['Writing-aiquota.txt', 'AI_QUOTA_EXHAUSTED'],
    ['Writing-ailimited.txt', 'AI_RATE_LIMITED'],
  ])('%s → %s', async (fileName, code) => {
    open(fileName)
    expect(await screen.findByText(t(`writing.job.waitingAi.${code}`))).toBeInTheDocument()
    expect(screen.getByText(t('writing.job.queued'))).toBeInTheDocument()
  })

  it('job đang chờ thường (không vì AI): không có câu chờ AI', async () => {
    const mock = createMockWriting({ jobQueuedMs: 60_000 })
    const jobId = mock.createJob('Writing-A1.txt', sampleTxt)
    const router = createMemoryRouter([{ path: '/new', element: <WritingImportPage /> }], { initialEntries: [`/new?job=${jobId}`] })
    render(
      <TestProviders writing={{ import: mock.import, catalog: mock.catalog }}>
        <RouterProvider router={router} />
      </TestProviders>,
    )
    expect(await screen.findByText(t('writing.job.queued'))).toBeInTheDocument()
    expect(screen.queryByText(t('writing.job.waitingAi.AI_QUOTA_EXHAUSTED'))).not.toBeInTheDocument()
    expect(screen.queryByText(t('writing.job.waitingAi.AI_RATE_LIMITED'))).not.toBeInTheDocument()
  })
})
