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

const ROWS = [1, 2, 3].map((n) => ({ itemId: `c${n}`, skill: 'listening', title: `Bài nghe ${n}`, topic: 'Daily Life', cefrLevel: 'A1', questionCount: 2, status: 'active', createdAt: '2026-12-01T00:00:00Z' }))
const OPTIONS = { voices: ['Kore', 'Puck'], topics: ['Daily Life', 'Travel'], limits: { maxSpeakers: 2, maxTranscriptChars: 3000, maxCsvBytes: 2097152, maxFileBytes: 5242880 } }

/** Catalog thật chạy trên fetch giả theo openapi (PR #45); mọi lời gọi được ghi lại. */
function apiCatalog() {
  const calls: string[] = []
  const urls: URL[] = []
  const fetchFn = vi.fn(async (req: Request) => {
    const path = new URL(req.url).pathname
    calls.push(`${req.method} ${path}`)
    urls.push(new URL(req.url))
    const body = path.endsWith('/admin/listening/options') ? OPTIONS : path.endsWith('/admin/imports') ? { items: [], page: 1, limit: 20, total: 0 } : { items: ROWS, page: 1, limit: 20, total: ROWS.length }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
  return { catalog: createApiListeningCatalogRepository(createPelaClient('https://api.example.test/v1', [], { fetch: fetchFn })), calls, urls }
}

const ORDER_HINTS = ['needTopicLevel', 'needPublished', 'needNoSearch', 'active'] as const
// Lọc đủ điều kiện để đổi thứ tự bật nếu danh sách có `orderIndex` (topic + level + đang dùng, không tìm kiếm).
const SORTABLE_URL = '/question-bank?tab=listening&topic=Daily+Life&cefrLevel=A1&status=published'

function renderList(path: string, catalog: ReturnType<typeof apiCatalog>['catalog'] | ReturnType<typeof createMockListening>['catalog'], importPort = createMockListening().import) {
  const router = createMemoryRouter([{ path: '/question-bank', element: <QuestionBankPage /> }], { initialEntries: [path] })
  render(
    <TestProviders listening={{ import: importPort, catalog }}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
}

describe('Listening ở chế độ API (openapi PR #45): phần API-77 chưa có bị ẩn', () => {
  it('danh sách: không đổi thứ tự, không cột thời lượng, không sắp xếp (cần orderIndex, durationSec: API-77)', async () => {
    const { catalog, calls } = apiCatalog()
    expect(catalog.capabilities).toMatchObject({ reorder: false, listExtras: false })
    renderList(SORTABLE_URL, catalog)
    // Danh sách dựng lại khi topic từ server về (API-30): truy vấn lại thay vì giữ phần tử cũ.
    await waitFor(() => expect(screen.getByText('Bài nghe 1')).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: /Chuyển .* (lên|xuống)/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: t('table.orderColumn') })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: t('listening.list.cols.duration') })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: new RegExp(t('listening.list.cols.title')) })).not.toBeInTheDocument()
    for (const key of ORDER_HINTS) expect(screen.queryByText(t(`listening.list.order.${key}`, { count: 3, max: 50 }))).not.toBeInTheDocument()
    // Trạng thái audio chưa biết (API-77): không gắn nhãn "Chưa có audio".
    expect(screen.queryByText(t('listening.list.noAudio'))).not.toBeInTheDocument()
    expect(calls).toContain('GET /v1/admin/question-bank')
  })

  it('danh sách: sort trên URL (link từ bản mock) không được gửi; lọc topic + level vẫn phân trang thường (không tải cả nhóm 51 dòng)', async () => {
    const { catalog, urls } = apiCatalog()
    renderList(`${SORTABLE_URL}&sort=title%3Aasc`, catalog)
    await waitFor(() => expect(screen.getByText('Bài nghe 1')).toBeInTheDocument())
    const lists = urls.filter((u) => u.pathname.endsWith('/admin/question-bank'))
    expect(lists.length).toBeGreaterThan(0)
    for (const u of lists) {
      expect(u.searchParams.has('sort')).toBe(false)
      expect(u.searchParams.get('limit')).toBe('20')
    }
  })

  it('đối chứng: cùng đường dẫn với mock (có API-77) thì có nhãn đổi thứ tự, nên các khẳng định ẩn ở trên có ý nghĩa', async () => {
    const mock = createMockListening()
    renderList('/question-bank?topic=Daily+Life&cefrLevel=A1&status=published', mock.catalog, mock.import)
    expect(await screen.findByText(t('listening.list.order.active'))).toBeInTheDocument()
  })

  it('danh sách: giọng, topic (API-30) và dải job (API-31) đọc từ server thật', async () => {
    const { catalog, calls } = apiCatalog()
    renderList('/question-bank?tab=listening', catalog)
    expect(await screen.findByText('Bài nghe 1')).toBeInTheDocument()
    expect(await screen.findByLabelText(t('listening.list.topic'))).toBeInTheDocument()
    await waitFor(() => expect(calls).toEqual(expect.arrayContaining(['GET /v1/admin/listening/options', 'GET /v1/admin/imports'])))
  })

  it('trang nhập: ô giọng là danh sách chọn từ server (API-30); không có nút "Xử lý lại" từng bài (không có trong thiết kế)', async () => {
    const mock = createMockListening({ ttsMs: 0 })
    const jobId = mock.createJob(ONE_CLIP_CSV)
    const { catalog } = apiCatalog()
    const router = createMemoryRouter([{ path: '/new', element: <ListeningImportPage /> }], { initialEntries: [`/new?job=${jobId}`] })
    render(
      <TestProviders listening={{ import: mock.import, catalog }}>
        <RouterProvider router={router} />
      </TestProviders>,
    )
    const voice = await screen.findAllByLabelText(t('listening.clip.voiceOf', { speaker: 'A' }))
    await waitFor(() => expect(voice[0]!.tagName).toBe('SELECT'))
    expect(screen.queryByRole('button', { name: t('listening.clip.reprocessAria', { n: 1 }) })).not.toBeInTheDocument()
  })
})
