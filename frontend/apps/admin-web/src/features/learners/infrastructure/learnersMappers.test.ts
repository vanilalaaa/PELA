import { describe, expect, it } from 'vitest'
import { toBulkResult, toLearner, toLearnerDetail, toLearnerPage } from './learnersMappers'
import type { AdminLearnerRowDto, AdminUserDetailDto, AdminUserReportDto, AdminUserRowDto } from './learnersDtos'

const user = (patch: Partial<AdminUserRowDto> = {}): AdminUserRowDto => ({
  userId: 'u1',
  fullName: 'Ten',
  email: 'a@b.c',
  username: 'ten',
  avatarUrl: null,
  role: 'learner',
  status: 'active',
  cefrLevel: 'A2',
  createdAt: '2026-12-01T01:00:00Z',
  suspendedUntil: null,
  suspendReason: null,
  deletionRequestedAt: null,
  deletionScheduledAt: null,
  ...patch,
})
const row = (patch: Partial<AdminUserRowDto> = {}): AdminLearnerRowDto => ({ user: user(patch), lessonsCompleted: 4 })
const report = (patch: Partial<AdminUserReportDto> = {}): AdminUserReportDto => ({
  reportId: 'r1',
  reporter: { userId: 'x' },
  reported: { userId: 'u1' },
  reason: 'spam',
  status: 'open',
  openReportsAboutReported: 1,
  createdAt: '2026-12-01T00:00:00Z',
  ...patch,
})

describe('learnersMappers (openapi AdminLearnerRow, getLearner)', () => {
  it('giữ nguyên status server trả, không suy từ suspendedUntil (UC-16 A2)', () => {
    // Ngày đình chỉ đã qua nhưng server vẫn trả suspended (job tự gỡ chưa chạy): hiển thị đúng suspended.
    expect(toLearner(row({ status: 'suspended', suspendedUntil: '2020-01-01T00:00:00Z', suspendReason: 'x' })).status).toBe('suspended')
    expect(toLearner(row({ status: 'active', suspendedUntil: '2099-01-01T00:00:00Z' })).status).toBe('active')
  })

  it('dòng lồng `user` → domain phẳng; null thành chuỗi rỗng / null; cấp lạ thành null; `deleted` xem như Chờ xóa', () => {
    const u = toLearner(row({ fullName: null, email: null, cefrLevel: 'Z9' }))
    expect([u.fullName, u.email, u.cefrLevel, u.lessonsCompleted, u.registeredAt]).toEqual(['', '', null, 4, '2026-12-01T01:00:00Z'])
    expect(toLearner(row({ status: 'deleted' })).status).toBe('pending_deletion')
  })

  it('trang: số ngày chờ xóa chỉ có khi server trả (API-73), không thì null', () => {
    expect(toLearnerPage({ items: [row()], page: 1, limit: 20, total: 9 })).toMatchObject({ total: 9, deletionGraceDays: null, items: [{ userId: 'u1' }] })
    expect(toLearnerPage({ items: [], page: 1, limit: 20, total: 0, deletionGraceDays: 30 }).deletionGraceDays).toBe(30)
  })

  it('chi tiết: tiến độ từ starTotal / currentStreak, hai khối report, hoạt động theo nguồn (tiêu đề chỉ khi có, API-76)', () => {
    const dto: AdminUserDetailDto = {
      user: user(),
      starTotal: 5,
      allTimeRank: null,
      currentStreak: 2,
      lessonsCompleted: 4,
      wordsLearned: 10,
      finalTestsPassed: 0,
      activity: [
        { source: 'daily', refId: null, stars: 3, occurredAt: '2026-12-02T00:00:00Z' },
        { source: 'lesson', refId: null, stars: 2, occurredAt: '2026-12-01T00:00:00Z', title: 'Bai 1', lessonOrder: 2 },
        { source: 'final_test', refId: null, stars: 0, occurredAt: '2026-11-30T00:00:00Z', title: 'Work', passed: false },
        { source: 'streak_bonus' as 'lesson', refId: null, stars: 1, occurredAt: '2026-11-29T00:00:00Z' },
      ],
      reportsAbout: { total: 12, openCount: 3, items: [report(), report({ reportId: 'r2', reason: 'la' })] },
      reportsBy: { total: 0, items: [] },
    }
    const d = toLearnerDetail(dto)
    expect(d.progress).toEqual({ stars: 5, streakDays: 2, lessonsCompleted: 4 })
    expect(d.username).toBe('ten')
    expect(d.deletionGraceDays).toBeNull()
    expect(d.activity.map((a) => [a.source, a.title, a.lessonOrder, a.passed, a.stars])).toEqual([
      ['daily', null, null, null, 3],
      ['lesson', 'Bai 1', 2, null, 2],
      ['final_test', 'Work', null, false, 0],
      // Nguồn server mới hơn bản này: nhãn chung, không đoán là Bài học.
      ['other', null, null, null, 1],
    ])
    expect(d.reportsAbout).toMatchObject({ total: 12, openCount: 3, items: [{ reportId: 'r1', reason: 'spam', status: 'open' }, { reason: 'other' }] })
    expect(d.reportsBy).toEqual({ total: 0, items: [] })
  })

  it('kết quả hàng loạt: đếm succeeded, lấy thời hạn, giữ lý do bỏ qua', () => {
    const out = toBulkResult({
      succeeded: [{ userId: 'a', before: 'active', after: 'suspended', suspendedUntil: '2026-12-10T00:00:00Z' }],
      skipped: [{ userId: 'b', reason: 'target_is_admin' }],
    })
    expect(out).toEqual({ succeeded: 1, suspendedUntil: '2026-12-10T00:00:00Z', skipped: [{ userId: 'b', reason: 'target_is_admin' }] })
  })
})
