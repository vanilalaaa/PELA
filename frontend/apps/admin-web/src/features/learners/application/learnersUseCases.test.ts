import { describe, expect, it, vi } from 'vitest'
import { countSkips, createLearnersUseCases, skippedTotal } from './learnersUseCases'
import type { LearnersPort } from './ports'
import type { Learner, LearnerListQuery, LearnerStatus } from './types'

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
    suspend: vi.fn(async (ids) => ({ succeeded: ids.length, suspendedUntil: '2026-12-10T00:00:00Z', skipped: [] })),
    unsuspend: vi.fn(async (ids) => ({ succeeded: ids.length, suspendedUntil: null, skipped: [] })),
    remove: vi.fn(async () => ({ deletionScheduledAt: '2027-01-02T00:00:00Z' })),
    ...overrides,
  }
  return { port, uc: createLearnersUseCases(port) }
}
const spec = { days: 7, reason: 'x' }

describe('createLearnersUseCases', () => {
  it('danh sách: giữ sắp xếp đúng hợp đồng, bỏ trường server không nhận (link cũ ?sort=lessonsCompleted) để server dùng mặc định', async () => {
    const list = vi.fn(async (_q: LearnerListQuery) => ({ items: [], total: 0, deletionGraceDays: null }))
    const { uc } = setup({ list })
    const base = { q: '', status: null, cefrLevel: null, from: null, to: null, page: 1, pageSize: 20 } as const
    await uc.list({ ...base, sort: { field: 'cefrLevel', dir: 'asc' } })
    await uc.list({ ...base, sort: { field: 'lessonsCompleted', dir: 'desc' } })
    expect(list.mock.calls.map(([q]) => q.sort)).toEqual([{ field: 'cefrLevel', dir: 'asc' }, null])
  })

  it('đình chỉ: chỉ gửi tài khoản đang hoạt động; đang bị đình chỉ và chờ xóa bị bỏ qua và đếm', async () => {
    const { port, uc } = setup()
    const out = await uc.suspend([learner('a', 'active'), learner('b', 'suspended'), learner('c', 'pending_deletion'), learner('d', 'active')], spec)
    expect(port.suspend).toHaveBeenCalledWith(['a', 'd'], spec)
    expect(out).toEqual({ done: 2, skipped: [{ reason: 'already_suspended', count: 1 }, { reason: 'pending_deletion', count: 1 }], suspendedUntil: '2026-12-10T00:00:00Z' })
  })

  it('đình chỉ: không có tài khoản hợp lệ thì không gọi server', async () => {
    const { port, uc } = setup()
    expect(await uc.suspend([learner('b', 'suspended'), learner('c', 'pending_deletion')], spec)).toEqual({ done: 0, skipped: [{ reason: 'already_suspended', count: 1 }, { reason: 'pending_deletion', count: 1 }], suspendedUntil: null })
    expect(port.suspend).not.toHaveBeenCalled()
  })

  it('đình chỉ: server bỏ qua thêm (trạng thái đổi giữa chừng, Admin) được gộp theo lý do', async () => {
    const { uc } = setup({ suspend: vi.fn(async () => ({ succeeded: 1, suspendedUntil: null, skipped: [{ userId: 'b', reason: 'target_is_admin' as const }] })) })
    expect(await uc.suspend([learner('a', 'active'), learner('b', 'active'), learner('c', 'suspended')], { days: null, reason: 'x' })).toEqual({
      done: 1,
      skipped: [{ reason: 'already_suspended', count: 1 }, { reason: 'target_is_admin', count: 1 }],
      suspendedUntil: null,
    })
  })

  it('gỡ đình chỉ: chỉ gửi tài khoản đang bị đình chỉ, dòng khác bị bỏ qua', async () => {
    const { port, uc } = setup()
    const out = await uc.unsuspend([learner('a', 'active'), learner('b', 'suspended'), learner('c', 'pending_deletion')])
    expect(port.unsuspend).toHaveBeenCalledWith(['b'])
    expect(out).toEqual({ done: 1, skipped: [{ reason: 'not_suspended', count: 2 }] })
  })

  it('gỡ đình chỉ: toàn dòng không hợp lệ thì không gọi server', async () => {
    const { port, uc } = setup()
    expect(await uc.unsuspend([learner('a', 'active')])).toEqual({ done: 0, skipped: [{ reason: 'not_suspended', count: 1 }] })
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

describe('countSkips / skippedTotal', () => {
  it('đếm theo lý do, giữ thứ tự xuất hiện đầu tiên', () => {
    const c = countSkips(['not_found', 'already_suspended', 'not_found'])
    expect(c).toEqual([{ reason: 'not_found', count: 2 }, { reason: 'already_suspended', count: 1 }])
    expect(skippedTotal(c)).toBe(3)
  })
})
