/** Chế độ API của Listening: phần không có trong thiết kế (đổi thứ tự API-26, giọng và giới hạn API-30, dải job API-31) bị ẩn. */
import { createPelaClient } from '@pela/api-contract'
import sampleCsv from '@pela/fixtures/mock/listening-import.csv?raw'
import { render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { createApiListeningCatalogRepository } from '@/features/question-bank/infrastructure/ApiListeningCatalogRepository'
import { createMockListening } from '@/features/question-bank/infrastructure/mock/createMockListening'
import { ListeningImportPage } from '@/features/question-bank/presentation/ListeningImportPage'
import { QuestionBankPage } from '@/features/question-bank/presentation/QuestionBankPage'
import { TestProviders } from '@/test/TestProviders'
import { vi as t } from '@/test/viText'

/**
 * Một bài nghe của CSV mẫu là đủ để kiểm ô giọng: cả tệp (~115 KB, nhiều bài) làm trang xem trước dựng hàng trăm ô nhập và
 * vượt 5 giây khi máy tải nặng (test chập chờn).
 */
const ONE_CLIP_CSV = sampleCsv
  .split('\n')
  .filter((line, i) => i === 0 || line.startsWith('A1-DLF-01,'))
  .join('\n')

const ROWS = [1, 2, 3].map((n) => ({ clipId: `c${n}`, title: `Bài nghe ${n}`, topic: 'Daily Life', cefrLevel: 'A1', questionCount: 2, durationSec: 30, orderIndex: n, status: 'published', audioStatus: 'ready', createdAt: '2026-12-01T00:00:00Z' }))

/** Catalog thật chạy trên fetch giả; mọi lời gọi được ghi lại để chứng minh không có request nào cho phần bị ẩn. */
function apiCatalog() {
  const calls: string[] = []
  const fetchFn = vi.fn(async (req: Request) => {
    calls.push(`${req.method} ${new URL(req.url).pathname}`)
    return new Response(JSON.stringify({ items: ROWS, total: ROWS.length }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
  return { catalog: createApiListeningCatalogRepository(createPelaClient('https://api.example.test/v1', [], { fetch: fetchFn })), calls }
}

const ORDER_HINTS = ['needTopicLevel', 'needPublished', 'needNoSearch', 'active'] as const
// Lọc đủ điều kiện để đổi thứ tự bật nếu có API-26 (topic + level + đã đăng, không tìm kiếm).
const SORTABLE_URL = '/question-bank?tab=listening&topic=Daily+Life&cefrLevel=A1&status=published'

function renderList(path: string, catalog: ReturnType<typeof apiCatalog>['catalog'] | ReturnType<typeof createMockListening>['catalog'], importPort = createMockListening().import) {
  const router = createMemoryRouter([{ path: '/question-bank', element: <QuestionBankPage /> }], { initialEntries: [path] })
  render(
    <TestProviders listening={{ import: importPort, catalog }}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
}

describe('Listening ở chế độ API: phần ngoài thiết kế bị ẩn', () => {
  it('danh sách: không có đổi thứ tự (API-26): không tay nắm, không nút Lên/Xuống, không gợi ý hay nhãn "đang bật"', async () => {
    const { catalog, calls } = apiCatalog()
    expect(catalog.capabilities.reorder).toBe(false)
    renderList(SORTABLE_URL, catalog)
    expect(await screen.findByText('Bài nghe 1')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Chuyển .* (lên|xuống)/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: new RegExp(t('table.reorderHandle', { name: '' }).trim()) })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: t('table.orderColumn') })).not.toBeInTheDocument()
    for (const key of ORDER_HINTS) expect(screen.queryByText(t(`listening.list.order.${key}`, { count: 3, max: 50 }))).not.toBeInTheDocument()
    expect(new Set(calls)).toEqual(new Set(['GET /v1/admin/question-bank']))
  })

  it('đối chứng: cùng đường dẫn với mock (có API-26) thì có nhãn đổi thứ tự, nên các khẳng định ẩn ở trên có ý nghĩa', async () => {
    const mock = createMockListening()
    renderList('/question-bank?topic=Daily+Life&cefrLevel=A1&status=published', mock.catalog, mock.import)
    expect(await screen.findByText(t('listening.list.order.active'))).toBeInTheDocument()
  })

  it('danh sách: không có dải "Bản nhập đang chạy" (API-31) và không gọi job; không có bộ lọc topic (API-30)', async () => {
    const { catalog, calls } = apiCatalog()
    const listJobs = vi.spyOn(catalog, 'listJobs')
    renderList('/question-bank?tab=listening', catalog)
    expect(await screen.findByText('Bài nghe 1')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: t('listening.list.jobs.title') })).not.toBeInTheDocument()
    expect(screen.queryByText(t('listening.list.jobs.title'))).not.toBeInTheDocument()
    expect(listJobs).not.toHaveBeenCalled()
    expect(screen.queryByLabelText(t('listening.list.topic'))).not.toBeInTheDocument()
    expect(screen.getByLabelText(t('listening.list.level'))).toBeInTheDocument()
    expect(calls.every((c) => c === 'GET /v1/admin/question-bank')).toBe(true)
  })

  it('trang nhập: không có danh sách giọng (API-30): ô giọng là ô nhập chữ; giới hạn dùng mặc định; không có request nào cho giọng, giới hạn, job', async () => {
    const mock = createMockListening({ ttsMs: 0 })
    const jobId = mock.createJob(ONE_CLIP_CSV)
    const { catalog, calls } = apiCatalog()
    const router = createMemoryRouter([{ path: '/new', element: <ListeningImportPage /> }], { initialEntries: [`/new?job=${jobId}`] })
    render(
      <TestProviders listening={{ import: mock.import, catalog }}>
        <RouterProvider router={router} />
      </TestProviders>,
    )
    const voice = await screen.findAllByLabelText(t('listening.clip.voiceOf', { speaker: 'A' }))
    expect(voice[0]!.tagName).toBe('INPUT')
    expect(screen.queryByRole('option', { name: t('listening.clip.chooseVoice') })).not.toBeInTheDocument()
    await waitFor(() => expect(calls).toEqual([]))
  })
})
