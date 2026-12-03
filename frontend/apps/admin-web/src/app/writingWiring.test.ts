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
    const mock = { import: {}, catalog: { capabilities: { options: true, jobs: true, manualEntry: true } }, createJob: vi.fn(), reset: vi.fn() }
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

  it('API: không gọi mock; nhập, danh sách đi đúng đường dẫn thiết kế; chỉ Nhập thủ công và phần thiếu endpoint bị ẩn', async () => {
    const { client, calls } = fakeApi({ items: [], total: 0 }, 200)
    const loadMock = vi.fn()
    const out = await wireWriting({ client, uploader, loadMock })
    expect(loadMock).not.toHaveBeenCalled()
    expect(out.catalog.capabilities).toEqual({ options: false, jobs: false, manualEntry: false })
    expect(await out.catalog.listJobs()).toEqual([])
    expect(await out.catalog.getOptions()).toEqual({ topics: [], limits: { maxFileBytes: null } })
    await out.catalog.listItems(query)
    expect(calls[0]).toMatch(/^GET \/v1\/admin\/question-bank\?.*skill=writing/)
    const bad = fakeApi()
    const failing = await wireWriting({ client: bad.client, uploader })
    await expect(failing.import.getImport('00000000-0000-4000-8000-000000000000')).rejects.toMatchObject({ status: 404 })
    expect(bad.calls).toEqual(['GET /v1/admin/imports/00000000-0000-4000-8000-000000000000'])
  })
})
