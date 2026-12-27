import { describe, expect, it, vi } from 'vitest'
import { createAdminsUseCases } from './adminsUseCases'
import type { AdminsPort } from './ports'
import type { AdminAccount } from './types'

const admin: AdminAccount = { userId: 'a', fullName: 'A', email: 'a@x', username: null, avatarUrl: null, status: 'active', joinedAt: '2026-06-01T00:00:00Z' }

describe('createAdminsUseCases.detail', () => {
  it('đếm thao tác từ 30 ngày trước (gồm hôm nay) theo giờ Việt Nam', async () => {
    const port: AdminsPort = { list: vi.fn(), get: vi.fn().mockResolvedValue({ admin, recentActions: [] }), countActions: vi.fn().mockResolvedValue(39) }
    const uc = createAdminsUseCases(port, () => Date.parse('2026-12-20T05:00:00Z'))
    const out = await uc.detail('a')
    expect(port.countActions).toHaveBeenCalledWith('a', '2026-11-21')
    expect(out.actions30d).toBe(39)
  })
  it('lỗi riêng của lần đếm không làm mất hồ sơ: actions30d = null', async () => {
    const port: AdminsPort = { list: vi.fn(), get: vi.fn().mockResolvedValue({ admin, recentActions: [] }), countActions: vi.fn().mockRejectedValue(new Error('x')) }
    const out = await createAdminsUseCases(port).detail('a')
    expect(out.admin).toBe(admin)
    expect(out.actions30d).toBeNull()
  })
  it('lỗi của hồ sơ thì ném ra (404 USER_NOT_FOUND hiện ở giao diện)', async () => {
    const port: AdminsPort = { list: vi.fn(), get: vi.fn().mockRejectedValue(new Error('404')), countActions: vi.fn().mockResolvedValue(0) }
    await expect(createAdminsUseCases(port).detail('a')).rejects.toThrow('404')
  })
})
