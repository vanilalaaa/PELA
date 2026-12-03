// @vitest-environment node
import { createPelaClient } from '@pela/api-contract'
import { describe, expect, it, vi } from 'vitest'
import { wireWriting } from './writingWiring'

/** Client API thật với fetch giả ghi lại lời gọi, để chứng minh chế độ API không chạm mock và không gọi mạng khi chưa nối. */
function fakeApi() {
  const calls: string[] = []
  const fetchFn = vi.fn(async (req: Request) => {
    calls.push(`${req.method} ${new URL(req.url).pathname}`)
    return new Response(JSON.stringify({ error: { code: 'X', message: 'x', details: {} } }), { status: 404, headers: { 'Content-Type': 'application/json' } })
  })
  return { client: createPelaClient('https://api.example.test/v1', [], { fetch: fetchFn }), calls }
}
const uploader = { upload: vi.fn() }

describe('wireWriting', () => {
  it('mock hoàn toàn: dùng server giả cho cả nhập và danh sách', async () => {
    const mock = { import: {}, catalog: { capabilities: { options: true, jobs: true, manualEntry: true } }, createJob: vi.fn(), reset: vi.fn() }
    const loadMock = vi.fn(async () => mock as never)
    const out = await wireWriting({ client: null, importSource: 'mock', catalogSource: 'mock', loadMock })
    expect(loadMock).toHaveBeenCalledTimes(1)
    expect(out).toMatchObject({ connected: true, import: mock.import, catalog: mock.catalog })
  })

  it('build không có mock mà không có client → lỗi rõ ràng', async () => {
    await expect(wireWriting({ client: null, importSource: 'mock', catalogSource: 'mock' })).rejects.toThrow()
  })

  it('API nhưng openapi chưa có endpoint (nguồn mock): chưa nối, không gọi mock, không gọi mạng, mọi thao tác từ chối', async () => {
    const { client, calls } = fakeApi()
    const loadMock = vi.fn()
    const out = await wireWriting({ client, importSource: 'mock', catalogSource: 'mock', uploader, loadMock })
    expect(loadMock).not.toHaveBeenCalled()
    expect(out.connected).toBe(false)
    expect(out.catalog.capabilities).toEqual({ options: false, jobs: false, manualEntry: false })
    expect(await out.catalog.listJobs()).toEqual([])
    expect(await out.catalog.getOptions()).toEqual({ topics: [], limits: { maxFileBytes: null } })
    await expect(out.catalog.listItems({ q: '', topic: null, cefrLevel: null, questionType: null, status: null, sort: null, page: 1, pageSize: 20 })).rejects.toThrow()
    await expect(out.import.getImport('x')).rejects.toThrow()
    await expect(out.import.uploadImport(new File(['x'], 'a.txt'))).rejects.toThrow()
    expect(calls).toEqual([])
    expect(uploader.upload).not.toHaveBeenCalled()
  })

  it('khi cả hai nguồn là api: dùng repository thật qua client, danh sách nối, catalog không có phần thiếu endpoint', async () => {
    const { client, calls } = fakeApi()
    const out = await wireWriting({ client, importSource: 'api', catalogSource: 'api', uploader })
    expect(out.connected).toBe(true)
    expect(out.catalog.capabilities).toEqual({ options: false, jobs: false, manualEntry: false })
    await expect(out.import.getImport('00000000-0000-4000-8000-000000000000')).rejects.toMatchObject({ status: 404 })
    expect(calls).toEqual(['GET /v1/admin/imports/00000000-0000-4000-8000-000000000000'])
  })
})
