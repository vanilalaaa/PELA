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
  it('mock hoàn toàn: dùng server giả cho cả nhập và danh sách', async () => {
    const mock = { import: {}, catalog: { capabilities: { options: true, jobs: true, reorder: true, listExtras: true, clipReprocess: true } }, reset: () => undefined }
    const loadMock = vi.fn(async () => mock as never)
    const out = await wireListening({ client: null, loadMock })
    expect(loadMock).toHaveBeenCalledTimes(1)
    expect(out).toMatchObject({ import: mock.import, catalog: mock.catalog })
  })

  it('build không có mock mà không có client → lỗi rõ ràng, không im lặng', async () => {
    await expect(wireListening({ client: null })).rejects.toThrow()
  })

  it('API: không gọi mock; danh sách, giọng và dải job theo openapi; sắp xếp, thời lượng, đổi thứ tự bật (API-77), kiểm lại một bài vẫn ẩn', async () => {
    const { client, calls } = fakeApi()
    const loadMock = vi.fn()
    const out = await wireListening({ client, loadMock })
    expect(loadMock).not.toHaveBeenCalled()
    expect(out.catalog.capabilities).toEqual({ options: true, jobs: true, reorder: true, listExtras: true, clipReprocess: false })
    await expect(out.catalog.listClips({ q: 'abc', topic: 'Travel', cefrLevel: 'A2', status: 'published', sort: { field: 'title', dir: 'asc' }, page: 2, pageSize: 50 })).rejects.toMatchObject({ status: 404 })
    await expect(out.catalog.getOptions()).rejects.toMatchObject({ status: 404 })
    await expect(out.catalog.listJobs()).rejects.toMatchObject({ status: 404 })
    expect(calls).toEqual(['GET /v1/admin/question-bank', 'GET /v1/admin/listening/options', 'GET /v1/admin/imports'])
  })

  it('API: "Hủy nhập" và "Xử lý lại" cả job gọi đúng đường dẫn openapi qua client thật (không qua mock)', async () => {
    const { client, calls } = fakeApi()
    const out = await wireListening({ client })
    await expect(out.import.cancel('j1')).rejects.toBeTruthy()
    await expect(out.import.reprocess('j1', null)).rejects.toBeTruthy()
    expect(calls).toEqual(['POST /v1/admin/imports/j1/cancel', 'POST /v1/admin/imports/j1/reprocess'])
  })
})
