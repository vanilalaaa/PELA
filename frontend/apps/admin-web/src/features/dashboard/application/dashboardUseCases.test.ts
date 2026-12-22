import { describe, expect, it, vi } from 'vitest'
import { createAppRatingsUseCases } from './dashboardUseCases'
import type { AppRatingsPort } from './ports'

const port = (): AppRatingsPort => ({ list: vi.fn().mockResolvedValue({ range: 'month', summary: { average: null, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } }, trend: [], items: [], total: 0 }) })

describe('createAppRatingsUseCases', () => {
  it('chế độ API (chưa có API-72): bỏ lọc số sao, kỳ tuần đổi về tháng', async () => {
    const p = port()
    await createAppRatingsUseCases(p, { starsFilter: false, weekRange: false, reviewer: false }).list({ range: 'week', stars: 3, page: 1, pageSize: 20 })
    expect(p.list).toHaveBeenCalledWith({ range: 'month', stars: null, page: 1, pageSize: 20 })
  })
  it('server hỗ trợ: gửi nguyên', async () => {
    const p = port()
    await createAppRatingsUseCases(p, { starsFilter: true, weekRange: true, reviewer: true }).list({ range: 'week', stars: 3, page: 2, pageSize: 20 })
    expect(p.list).toHaveBeenCalledWith({ range: 'week', stars: 3, page: 2, pageSize: 20 })
  })
})
