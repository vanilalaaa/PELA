// @vitest-environment node
import { createPelaClient } from '@pela/api-contract'
import { describe, expect, it, vi } from 'vitest'
import { wireLearners } from './learnersWiring'

const query = { q: '', status: null, cefrLevel: null, from: null, to: null, sort: null, page: 1, pageSize: 20 } as const

describe('wireLearners', () => {
  it('mock hoàn toàn: dùng server giả', async () => {
    const list = vi.fn(async () => ({ items: [], total: 0, deletionGraceDays: 30 }))
    const loadMock = vi.fn(async () => ({ learners: { list } }) as never)
    const uc = await wireLearners({ client: null, loadMock })
    await uc.list(query)
    expect(loadMock).toHaveBeenCalledTimes(1)
    expect(list).toHaveBeenCalledTimes(1)
  })

  it('build không có mock mà không có client → lỗi rõ ràng, không im lặng', async () => {
    await expect(wireLearners({ client: null })).rejects.toThrow()
  })

  it('API: mọi lời gọi đi qua client thật, không chạm mock', async () => {
    const calls: string[] = []
    const fetchFn = vi.fn(async (req: Request) => {
      calls.push(`${req.method} ${new URL(req.url).pathname}${new URL(req.url).search}`)
      return new Response(JSON.stringify({ items: [], page: 1, limit: 20, total: 0 }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    })
    const client = createPelaClient('https://api.example.test/v1', [], { fetch: fetchFn })
    const loadMock = vi.fn()
    const uc = await wireLearners({ client, loadMock })
    await uc.list({ ...query, q: 'an', status: 'suspended', from: '2026-12-01', to: '2026-12-03', sort: { field: 'createdAt', dir: 'desc' } })
    expect(loadMock).not.toHaveBeenCalled()
    expect(calls).toHaveLength(1)
    const url = new URL(`https://x${calls[0]!.split(' ')[1]}`)
    expect(url.pathname).toBe('/v1/admin/users')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: 'an',
      status: 'suspended',
      // C15: ngày yyyy-mm-dd theo giờ Việt Nam, tính cả hai đầu; cỡ trang là `limit` (C1).
      from: '2026-12-01',
      to: '2026-12-03',
      sort: 'createdAt:desc',
      page: '1',
      limit: '20',
    })
  })
})
