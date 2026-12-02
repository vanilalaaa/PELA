// @vitest-environment node
import { createPelaClient } from '@pela/api-contract'
import { describe, expect, it, vi } from 'vitest'
import { wireListening } from './listeningWiring'

/** Client API thật với fetch giả ghi lại lời gọi, để chứng minh chế độ API chỉ đi qua client này và không chạm mock. */
function fakeApi() {
  const calls: string[] = []
  const fetchFn = vi.fn(async (req: Request) => {
    calls.push(`${req.method} ${new URL(req.url).pathname}`)
    return new Response(JSON.stringify({ error: { code: 'X', message: 'x', details: {} } }), { status: 404, headers: { 'Content-Type': 'application/json' } })
  })
  return { client: createPelaClient('https://api.example.test/v1', [], { fetch: fetchFn }), calls, fetchFn }
}

describe('wireListening', () => {
  it('mock hoàn toàn: dùng server giả cho cả nhập và danh sách, catalog nối', async () => {
    const mock = { import: {}, catalog: { capabilities: { options: true, jobs: true, reorder: true } }, reset: () => undefined }
    const loadMock = vi.fn(async () => mock as never)
    const out = await wireListening({ client: null, catalogSource: 'mock', loadMock })
    expect(loadMock).toHaveBeenCalledTimes(1)
    expect(out).toMatchObject({ catalogConnected: true, import: mock.import, catalog: mock.catalog })
  })

  it('build không có mock mà không có client → lỗi rõ ràng, không im lặng', async () => {
    await expect(wireListening({ client: null, catalogSource: 'mock' })).rejects.toThrow()
  })

  it('API + danh sách chưa nối: nhập qua API, danh sách "chưa nối" (không dữ liệu), không gọi mock, không gọi mạng khi hỏi catalog', async () => {
    const { client, calls } = fakeApi()
    const loadMock = vi.fn()
    const out = await wireListening({ client, catalogSource: 'mock', loadMock })
    expect(loadMock).not.toHaveBeenCalled()
    expect(out.catalogConnected).toBe(false)
    expect(out.catalog.capabilities).toEqual({ options: false, jobs: false, reorder: false })
    await expect(out.catalog.listClips({ q: '', topic: null, cefrLevel: null, status: null, sort: null, page: 1, pageSize: 20 })).rejects.toThrow()
    expect(await out.catalog.listJobs()).toEqual([])
    expect(calls).toEqual([])
    await expect(out.import.getImport('00000000-0000-4000-8000-000000000000')).rejects.toMatchObject({ status: 404 })
    expect(calls).toEqual(['GET /v1/admin/imports/00000000-0000-4000-8000-000000000000'])
  })

  it('API + danh sách nối: danh sách theo GET /admin/question-bank?skill=listening; các phần thiếu endpoint tắt', async () => {
    const { client, calls } = fakeApi()
    const out = await wireListening({ client, catalogSource: 'api' })
    expect(out.catalogConnected).toBe(true)
    expect(out.catalog.capabilities).toEqual({ options: false, jobs: false, reorder: false })
    await expect(out.catalog.listClips({ q: 'abc', topic: 'Travel', cefrLevel: 'A2', status: 'published', sort: { field: 'title', dir: 'asc' }, page: 2, pageSize: 50 })).rejects.toMatchObject({ status: 404 })
    expect(calls[0]).toBe('GET /v1/admin/question-bank')
  })

  it('API: "Hủy nhập" và "Xử lý lại" gọi đúng đường dẫn theo Bảng 6.13 qua client thật (không qua mock)', async () => {
    const { client, calls } = fakeApi()
    const out = await wireListening({ client, catalogSource: 'mock' })
    await expect(out.import.cancel('j1')).rejects.toBeTruthy()
    await expect(out.import.reprocess('j1', 2)).rejects.toBeTruthy()
    expect(calls).toEqual(['POST /v1/admin/imports/j1/cancel', 'POST /v1/admin/imports/j1/reprocess'])
  })
})
