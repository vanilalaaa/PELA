// @vitest-environment node
import { createPelaClient } from '@pela/api-contract'
import { describe, expect, it, vi } from 'vitest'
import { wireWriting } from './writingWiring'

/** Client API thật với fetch giả ghi lại lời gọi, để chứng minh chế độ API đi đúng đường dẫn và không chạm mock. */
function fakeApi(body: unknown = { error: { code: 'X', message: 'x', details: {} } }, status = 404) {
  const calls: string[] = []
  const fetchFn = vi.fn(async (req: Request) => {
    calls.push(`${req.method} ${new URL(req.url).pathname}${new URL(req.url).search}`)
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  })
  return { client: createPelaClient('https://api.example.test/v1', [], { fetch: fetchFn }), calls }
}
const uploader = { upload: vi.fn() }
const query = { q: '', topic: null, cefrLevel: null, questionType: null, status: null, sort: null, page: 1, pageSize: 20 } as const

describe('wireWriting', () => {
  it('mock hoàn toàn: dùng server giả cho cả nhập và danh sách', async () => {
    const mock = { import: {}, catalog: { capabilities: { options: true, jobs: true, manualEntry: true, listFilters: true } }, createJob: vi.fn(), reset: vi.fn() }
    const loadMock = vi.fn(async () => mock as never)
    const out = await wireWriting({ client: null, loadMock })
    expect(loadMock).toHaveBeenCalledTimes(1)
    expect(out).toMatchObject({ import: mock.import, catalog: mock.catalog })
  })

  it('build không có mock mà không có client → lỗi rõ ràng', async () => {
    await expect(wireWriting({ client: null })).rejects.toThrow()
  })

  it('có client mà thiếu bộ tải tệp → lỗi rõ ràng, không im lặng', async () => {
    const { client } = fakeApi()
    await expect(wireWriting({ client })).rejects.toThrow()
  })

  it('API: không gọi mock; danh sách, topic, dải job, nhập thủ công theo openapi; lọc loại bài và sắp xếp theo enum (API-77)', async () => {
    const { client, calls } = fakeApi({ items: [], page: 1, limit: 20, total: 0, voices: [], topics: ['Work'], limits: { maxSpeakers: 2, maxTranscriptChars: 3000, maxCsvBytes: 1, maxFileBytes: 5242880 } }, 200)
    const loadMock = vi.fn()
    const out = await wireWriting({ client, uploader, loadMock })
    expect(loadMock).not.toHaveBeenCalled()
    expect(out.catalog.capabilities).toEqual({ options: true, jobs: true, manualEntry: true, listFilters: true })
    expect(await out.catalog.listJobs()).toEqual([])
    expect(calls[0]).toBe('GET /v1/admin/imports?kind=writing_file&status=queued,processing,preview_ready,failed&sort=createdAt%3Adesc&limit=20')
    expect(await out.catalog.getOptions()).toEqual({ topics: ['Work'], limits: { maxFileBytes: 5242880 } })
    await out.catalog.listItems({ ...query, questionType: 'essay', sort: { field: 'topic', dir: 'asc' } })
    expect(calls[2]).toMatch(/^GET \/v1\/admin\/question-bank\?.*skill=writing/)
    expect(calls[2]).toContain('taskType=essay')
    expect(calls[2]).toContain('sort=topic%3Aasc')
    // Trường của Listening hoặc loại bài lạ: không gửi (server sẽ 422).
    await out.catalog.listItems({ ...query, questionType: 'poem', sort: { field: 'durationSec', dir: 'asc' } })
    expect(calls[3]).not.toMatch(/taskType|sort=/)
    const bad = fakeApi()
    const failing = await wireWriting({ client: bad.client, uploader })
    await expect(failing.import.getImport('00000000-0000-4000-8000-000000000000')).rejects.toMatchObject({ status: 404 })
    expect(bad.calls).toEqual(['GET /v1/admin/imports/00000000-0000-4000-8000-000000000000'])
  })
})
