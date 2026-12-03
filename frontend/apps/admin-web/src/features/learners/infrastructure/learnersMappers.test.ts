import { describe, expect, it } from 'vitest'
import { toLearner, toLearnerDetail, toLearnerPage } from './learnersMappers'
import type { AdminUserDetailDto, AdminUserListItemDto } from './pendingContracts'

const item = (patch: Partial<AdminUserListItemDto> = {}): AdminUserListItemDto => ({
  userId: 'u1',
  fullName: 'Ten',
  email: 'a@b.c',
  avatarUrl: null,
  createdAt: '2026-12-01T01:00:00Z',
  cefrLevel: 'A2',
  lessonsCompleted: 4,
  status: 'active',
  suspendedUntil: null,
  suspendReason: null,
  deletionScheduledAt: null,
  ...patch,
})

describe('learnersMappers', () => {
  it('giữ nguyên status server trả, không suy từ suspendedUntil (UC-16 A2)', () => {
    // Ngày đình chỉ đã qua nhưng server vẫn trả suspended (job tự gỡ chưa chạy): hiển thị đúng suspended.
    const past = toLearner(item({ status: 'suspended', suspendedUntil: '2020-01-01T00:00:00Z', suspendReason: 'x' }))
    expect(past.status).toBe('suspended')
    // Ngược lại: ngày còn xa nhưng server trả active thì vẫn là active.
    expect(toLearner(item({ status: 'active', suspendedUntil: '2099-01-01T00:00:00Z' })).status).toBe('active')
  })

  it('đổi tên createdAt → registeredAt, thiếu trường tùy chọn thành null', () => {
    const dto = item() as Partial<AdminUserListItemDto>
    delete dto.avatarUrl
    delete dto.cefrLevel
    const u = toLearner(dto as AdminUserListItemDto)
    expect(u.registeredAt).toBe('2026-12-01T01:00:00Z')
    expect([u.avatarUrl, u.cefrLevel]).toEqual([null, null])
  })

  it('trang danh sách mang theo tổng và số ngày chờ xóa', () => {
    expect(toLearnerPage({ items: [item()], total: 9, deletionGraceDays: 30 })).toMatchObject({ total: 9, deletionGraceDays: 30, items: [{ userId: 'u1' }] })
  })

  it('chi tiết: hai khối report và số report đang mở', () => {
    const dto: AdminUserDetailDto = {
      ...item(),
      username: null,
      nativeLanguage: 'vi',
      deletionGraceDays: 30,
      progress: { stars: 5, streakDays: 2, lessonsCompleted: 4 },
      activity: [],
      reportsAbout: { total: 12, openCount: 3, items: [{ reportId: 'r1', reason: 'spam', status: 'open', createdAt: '2026-12-01T00:00:00Z' }] },
      reportsBy: { total: 0, items: [] },
    }
    const d = toLearnerDetail(dto)
    expect(d.reportsAbout).toMatchObject({ total: 12, openCount: 3, items: [{ reportId: 'r1', status: 'open' }] })
    expect(d.reportsBy).toEqual({ total: 0, items: [] })
    expect(d.progress).toEqual({ stars: 5, streakDays: 2, lessonsCompleted: 4 })
  })
})
