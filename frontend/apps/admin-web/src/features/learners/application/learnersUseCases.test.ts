import { describe, expect, it, vi } from 'vitest'
import { createLearnersUseCases } from './learnersUseCases'
import type { LearnersPort } from './ports'
import type { Learner, LearnerStatus } from './types'

const learner = (userId: string, status: LearnerStatus): Learner => ({
  userId,
  fullName: userId,
  email: `${userId}@x.test`,
  avatarUrl: null,
  registeredAt: '2026-01-01T00:00:00Z',
  cefrLevel: null,
  lessonsCompleted: 0,
  status,
  suspendedUntil: null,
  suspendReason: null,
  deletionScheduledAt: null,
})

function setup(overrides: Partial<LearnersPort> = {}) {
  const port: LearnersPort = {
    list: vi.fn(),
    get: vi.fn(),
    suspend: vi.fn(async (ids) => ({ suspended: ids.length, suspendedUntil: '2026-12-10T00:00:00Z' })),
    unsuspend: vi.fn(async (ids) => ({ unsuspended: ids.length })),
    remove: vi.fn(async () => ({ deletionScheduledAt: '2027-01-02T00:00:00Z' })),
    ...overrides,
  }
  return { port, uc: createLearnersUseCases(port) }
}
const spec = { days: 7, reason: 'x' }

describe('createLearnersUseCases', () => {
  it('đình chỉ: chỉ gửi tài khoản đang hoạt động; đang bị đình chỉ và chờ xóa bị bỏ qua và đếm', async () => {
    const { port, uc } = setup()
    const out = await uc.suspend([learner('a', 'active'), learner('b', 'suspended'), learner('c', 'pending_deletion'), learner('d', 'active')], spec)
    expect(port.suspend).toHaveBeenCalledWith(['a', 'd'], spec)
    expect(out).toEqual({ done: 2, skipped: 2, suspendedUntil: '2026-12-10T00:00:00Z' })
  })

  it('đình chỉ: không có tài khoản hợp lệ thì không gọi server', async () => {
    const { port, uc } = setup()
    expect(await uc.suspend([learner('b', 'suspended'), learner('c', 'pending_deletion')], spec)).toEqual({ done: 0, skipped: 2, suspendedUntil: null })
    expect(port.suspend).not.toHaveBeenCalled()
  })

  it('đình chỉ: server bỏ qua thêm (trạng thái đổi giữa chừng) vẫn được tính vào số bỏ qua', async () => {
    const { uc } = setup({ suspend: vi.fn(async () => ({ suspended: 1, suspendedUntil: null })) })
    expect(await uc.suspend([learner('a', 'active'), learner('b', 'active'), learner('c', 'suspended')], { days: null, reason: 'x' })).toEqual({ done: 1, skipped: 2, suspendedUntil: null })
  })

  it('gỡ đình chỉ: chỉ gửi tài khoản đang bị đình chỉ, dòng khác bị bỏ qua', async () => {
    const { port, uc } = setup()
    const out = await uc.unsuspend([learner('a', 'active'), learner('b', 'suspended'), learner('c', 'pending_deletion')])
    expect(port.unsuspend).toHaveBeenCalledWith(['b'])
    expect(out).toEqual({ done: 1, skipped: 2 })
  })

  it('gỡ đình chỉ: toàn dòng không hợp lệ thì không gọi server', async () => {
    const { port, uc } = setup()
    expect(await uc.unsuspend([learner('a', 'active')])).toEqual({ done: 0, skipped: 1 })
    expect(port.unsuspend).not.toHaveBeenCalled()
  })

  it('xóa từng tài khoản; chờ xóa bị từ chối ở client', async () => {
    const { port, uc } = setup()
    expect(await uc.remove(learner('a', 'suspended'))).toEqual({ deletionScheduledAt: '2027-01-02T00:00:00Z' })
    expect(port.remove).toHaveBeenCalledWith('a')
    await expect(uc.remove(learner('c', 'pending_deletion'))).rejects.toThrow()
    expect(port.remove).toHaveBeenCalledTimes(1)
  })
})
