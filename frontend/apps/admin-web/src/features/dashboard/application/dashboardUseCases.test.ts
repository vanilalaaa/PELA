import { describe, expect, it, vi } from 'vitest'
import { createAppRatingsUseCases } from './dashboardUseCases'
import type { AppRatingsPort } from './ports'

const port = (): AppRatingsPort => ({ list: vi.fn().mockResolvedValue({ range: 'week', summary: { average: null, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } }, trend: [], items: [], total: 0 }) })

describe('createAppRatingsUseCases', () => {
  it('gửi nguyên lọc số sao và kỳ tuần (API-72 đã có ở openapi)', async () => {
    const p = port()
    await createAppRatingsUseCases(p).list({ range: 'week', stars: 3, page: 2, pageSize: 20 })
    expect(p.list).toHaveBeenCalledWith({ range: 'week', stars: 3, page: 2, pageSize: 20 })
  })
})
