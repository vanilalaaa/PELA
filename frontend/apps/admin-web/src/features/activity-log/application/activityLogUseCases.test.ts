import { describe, expect, it, vi } from 'vitest'
import { createActivityLogUseCases } from './activityLogUseCases'
import type { ActivityLogPort } from './ports'

describe('createActivityLogUseCases', () => {
  it('chuyển truy vấn nguyên vẹn xuống port và mang theo capabilities', async () => {
    const port: ActivityLogPort = { list: vi.fn().mockResolvedValue({ items: [], total: 0 }), admins: vi.fn().mockResolvedValue([]) }
    const uc = createActivityLogUseCases(port, { actionGroupFilter: false })
    const query = { adminId: 'a', actionTypes: ['user.suspend'], from: '2026-12-01', to: null, page: 2, pageSize: 20 }
    await uc.list(query)
    await uc.admins()
    expect(port.list).toHaveBeenCalledWith(query)
    expect(port.admins).toHaveBeenCalledOnce()
    expect(uc.capabilities.actionGroupFilter).toBe(false)
  })
})
