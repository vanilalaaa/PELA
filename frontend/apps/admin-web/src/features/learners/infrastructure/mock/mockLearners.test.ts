import { ApiRequestError } from '@pela/api-contract'
import data from '@pela/fixtures/mock/learners-admin.json'
import { describe, expect, it } from 'vitest'
import type { LearnerListQuery } from '../../application/types'
import { createMockLearners } from './createMockLearners'
import { createMockLearnersServer } from './mockLearnersServer'
import { sampleId, seedId } from './mockLearnersStore'

const NOW = Date.parse('2026-12-03T05:00:00Z') // 12:00 ngày 03/12/2026 giờ Việt Nam
const query = (patch: Partial<LearnerListQuery> = {}): LearnerListQuery => ({ q: '', status: null, cefrLevel: null, from: null, to: null, sort: null, page: 1, pageSize: 100, ...patch })
const make = () => createMockLearners({ now: () => NOW })
const reject = async (p: Promise<unknown>) => (await p.then(() => null, (e: unknown) => e)) as ApiRequestError

describe('mock Tài khoản người học: danh sách', () => {
  it('48 học viên (8 seed + 40 mẫu), mới đăng ký lên đầu, không có Admin', async () => {
    const { learners, adminId } = make()
    const page = await learners.list(query())
    expect(page.total).toBe(48)
    expect(page.deletionGraceDays).toBe(30)
    expect(page.items.some((u) => u.userId === adminId)).toBe(false)
    const times = page.items.map((u) => Date.parse(u.registeredAt))
    expect(times).toEqual([...times].sort((a, b) => b - a))
  })

  it('sắp xếp: nhận đúng 5 trường của openapi; trường khác (lessonsCompleted) hoặc sai dạng → 422 VALIDATION_FAILED', async () => {
    const { learners } = make()
    for (const field of ['fullName', 'email', 'createdAt', 'cefrLevel', 'status']) {
      expect((await learners.list(query({ sort: { field, dir: 'asc' } }))).total).toBe(48)
    }
    // Gọi thẳng server giả: repository đã lọc trường theo enum trước khi gửi.
    const server = createMockLearnersServer({ now: () => NOW })
    for (const sort of ['lessonsCompleted:desc', 'username:asc', ':desc', 'fullName:up']) {
      const res = await server.fetch(new Request(`http://mock.pela.local/v1/admin/users?sort=${sort}`))
      expect(res.status, sort).toBe(422)
      expect((await res.json()).error).toMatchObject({ code: 'VALIDATION_FAILED', details: [{ field: 'sort', code: 'INVALID' }] })
    }
  })

  it('lọc trạng thái: 40 đang hoạt động, 6 đang bị đình chỉ (1 vĩnh viễn), 2 chờ xóa kèm ngày xóa', async () => {
    const { learners } = make()
    expect((await learners.list(query({ status: 'active' }))).total).toBe(40)
    const suspended = await learners.list(query({ status: 'suspended' }))
    expect(suspended.total).toBe(6)
    expect(suspended.items.filter((u) => u.suspendedUntil === null)).toHaveLength(1)
    expect(suspended.items.every((u) => u.suspendReason)).toBe(true)
    const pending = await learners.list(query({ status: 'pending_deletion' }))
    expect(pending.total).toBe(2)
    expect(pending.items.every((u) => u.deletionScheduledAt !== null && u.suspendedUntil === null)).toBe(true)
  })

  it('Khoa (seed) đang bị đình chỉ 7 ngày từ hôm qua: đến 09/12/2026, kèm lý do', async () => {
    const { learners } = make()
    const khoa = (await learners.list(query({ q: 'khoa demo' }))).items[0]!
    expect(khoa.userId).toBe(seedId(8))
    expect(khoa.status).toBe('suspended')
    expect(khoa.suspendedUntil?.slice(0, 10)).toBe('2026-12-09')
    expect(khoa.suspendReason).toBe('Spam trong lời mời kết bạn')
  })

  it('tìm theo tên hoặc email, không phân biệt dấu', async () => {
    const { learners } = make()
    const byAccent = await learners.list(query({ q: 'nguyen' }))
    const byDiacritic = await learners.list(query({ q: 'Nguyễn' }))
    expect(byAccent.total).toBeGreaterThan(0)
    expect(byAccent.items.map((u) => u.userId)).toEqual(byDiacritic.items.map((u) => u.userId))
    expect((await learners.list(query({ q: 'learner3@pela' }))).items.map((u) => u.userId)).toEqual([seedId(3)])
    expect((await learners.list(query({ q: 'khong-co-ai' }))).total).toBe(0)
  })

  it('lọc cấp độ và khoảng ngày đăng ký (bao trọn ngày cuối, giờ Việt Nam)', async () => {
    const { learners } = make()
    const b1 = await learners.list(query({ cefrLevel: 'B1' }))
    expect(b1.total).toBeGreaterThan(0)
    expect(b1.items.every((u) => u.cefrLevel === 'B1')).toBe(true)
    const today = await learners.list(query({ from: '2026-12-03', to: '2026-12-03' }))
    expect(today.total).toBe(3)
    expect(today.items.every((u) => u.registeredAt.startsWith('2026-12-03'))).toBe(true)
    const week = await learners.list(query({ from: '2026-11-27', to: '2026-12-03' }))
    expect(week.total).toBeGreaterThan(today.total)
    expect((await learners.list(query({ from: '2026-12-04' }))).total).toBe(0)
  })

  it('sắp xếp và phân trang theo server', async () => {
    const { learners } = make()
    const byName = await learners.list(query({ sort: { field: 'fullName', dir: 'asc' }, pageSize: 10 }))
    expect(byName.items).toHaveLength(10)
    const names = byName.items.map((u) => u.fullName)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'vi')))
    const byLevel = await learners.list(query({ sort: { field: 'cefrLevel', dir: 'asc' }, pageSize: 100 }))
    const levels = byLevel.items.map((u) => u.cefrLevel ?? '')
    expect(levels).toEqual([...levels].sort((a, b) => a.localeCompare(b, 'vi')))
    const page5 = await learners.list(query({ page: 5, pageSize: 10 }))
    expect(page5.items).toHaveLength(8)
    expect(page5.total).toBe(48)
  })
})

describe('mock Tài khoản người học: dữ liệu mẫu', () => {
  it('dòng mẫu có email thật và username; seed của Văn giữ email learnerN@pela.local', async () => {
    const { learners } = make()
    const { items } = await learners.list(query())
    const samples = items.filter((u) => !u.email.startsWith('learner'))
    expect(samples).toHaveLength(40)
    for (const u of samples) expect(u.email).toMatch(/^[a-z]+\.[a-z]+@example\.com$/)
    expect(new Set(samples.map((u) => u.email)).size).toBe(40)
    const first = await learners.get(sampleId(1))
    expect(first.username).toMatch(/^[a-z]+_[a-z]+$/)
    for (const u of items) expect((await learners.get(u.userId)).username).toBeTruthy()
    expect((await learners.get(seedId(3))).email).toBe('learner3@pela.local')
  })

  it('một nửa dòng mẫu có hoạt động, Sao, streak và report (về họ và do họ gửi), nửa còn lại chưa học', async () => {
    const { learners } = make()
    let withData = 0
    for (let n = 1; n <= 40; n++) {
      const d = await learners.get(sampleId(n))
      const has = d.activity.length > 0
      if (has) {
        withData++
        expect(d.progress.stars).toBeGreaterThan(0)
        expect(d.reportsAbout.total).toBeGreaterThan(0)
        expect(d.reportsBy.total).toBeGreaterThan(0)
        if (d.status === 'active') expect(d.progress.streakDays).toBeGreaterThan(0)
      } else {
        expect([d.progress.stars, d.progress.streakDays, d.lessonsCompleted]).toEqual([0, 0, 0])
      }
    }
    expect(withData).toBe(20)
  })
})

describe('mock Tài khoản người học: chi tiết', () => {
  it('hồ sơ, tiến độ, hoạt động và report về/do người này', async () => {
    const { learners } = make()
    const giang = await learners.get(seedId(6))
    expect(giang.username).toBe('demo_giang')
    expect(giang.progress.lessonsCompleted).toBe(giang.lessonsCompleted)
    expect(giang.activity.length).toBeGreaterThan(0)
    expect(giang.reportsAbout.total).toBe(2)
    expect(giang.reportsAbout.openCount).toBe(1)
    expect(giang.reportsAbout.items.map((r) => r.reason)).toEqual(['offensive_name', 'impersonation'])
    expect(giang.reportsBy.total).toBe(0)
    const hoa = await learners.get(seedId(7))
    expect(hoa.reportsBy.items.map((r) => [r.reason, r.status])).toEqual([['spam', 'actioned']])
  })

  it('mỗi loại report tối đa 10 mục gần nhất kèm tổng số', async () => {
    const { learners } = make()
    const detail = await learners.get(sampleId(data.sample.manyReports.targetIndex + 1))
    expect(detail.reportsAbout.total).toBe(13)
    expect(detail.reportsAbout.items).toHaveLength(10)
    expect(detail.reportsAbout.openCount).toBe(2)
    const times = detail.reportsAbout.items.map((r) => Date.parse(r.createdAt))
    expect(times).toEqual([...times].sort((a, b) => b - a))
  })

  it('id của Admin và id không tồn tại cho cùng một lỗi 404 USER_NOT_FOUND (UC-16 E1)', async () => {
    const { learners, adminId } = make()
    const admin = await reject(learners.get(adminId))
    const unknown = await reject(learners.get('00000000-0000-4000-8000-000000000999'))
    for (const e of [admin, unknown]) {
      expect(e).toBeInstanceOf(ApiRequestError)
      expect([e.status, e.code]).toEqual([404, 'USER_NOT_FOUND'])
    }
    expect(admin.message).toBe(unknown.message)
    expect(admin.details).toEqual(unknown.details)
  })
})

describe('mock Tài khoản người học: đình chỉ, gỡ đình chỉ, xóa', () => {
  it('đình chỉ N ngày: chỉ tài khoản đang hoạt động bị đổi; đã bị đình chỉ, chờ xóa, Admin và id lạ bị bỏ qua', async () => {
    const { learners, adminId } = make()
    const pendingId = (await learners.list(query({ status: 'pending_deletion' }))).items[0]!.userId
    const before = await learners.get(seedId(8))
    const result = await learners.suspend([seedId(1), seedId(2), seedId(8), pendingId, adminId, 'khong-co'], { days: 7, reason: 'Vi pham' })
    expect(result.succeeded).toBe(2)
    expect(result.skipped.map((s) => s.reason)).toEqual(['already_suspended', 'pending_deletion', 'target_is_admin', 'not_found'])
    expect(result.suspendedUntil).toBe(new Date(NOW + 7 * 86_400_000).toISOString())
    const one = await learners.get(seedId(1))
    expect([one.status, one.suspendReason, one.suspendedUntil]).toEqual(['suspended', 'Vi pham', result.suspendedUntil])
    const khoa = await learners.get(seedId(8))
    expect(khoa.suspendedUntil).toBe(before.suspendedUntil)
    expect(khoa.suspendReason).toBe(before.suspendReason)
    expect((await learners.get(pendingId)).status).toBe('pending_deletion')
  })

  it('đình chỉ vĩnh viễn (gửi permanent) không có ngày hết hạn', async () => {
    const { learners } = make()
    const result = await learners.suspend([seedId(3)], { days: null, reason: 'Vi pham nang' })
    expect(result).toEqual({ succeeded: 1, suspendedUntil: null, skipped: [] })
    const u = await learners.get(seedId(3))
    expect([u.status, u.suspendedUntil]).toEqual(['suspended', null])
  })

  it('từ chối lý do rỗng, quá 255 ký tự hoặc số ngày sai bằng 422', async () => {
    const { learners } = make()
    for (const spec of [
      { days: 7, reason: '   ' },
      { days: 7, reason: 'a'.repeat(256) },
      { days: 0, reason: 'x' },
      { days: 1.5, reason: 'x' },
    ]) {
      const e = await reject(learners.suspend([seedId(1)], spec))
      expect([e.status, e.code]).toEqual([422, 'VALIDATION_FAILED'])
    }
    expect((await learners.get(seedId(1))).status).toBe('active')
  })

  it('gỡ đình chỉ: chỉ tài khoản đang bị đình chỉ, xóa ngày hết hạn và lý do', async () => {
    const { learners } = make()
    const result = await learners.unsuspend([seedId(8), seedId(1)])
    expect(result.succeeded).toBe(1)
    expect(result.skipped).toEqual([{ userId: seedId(1), reason: 'not_suspended' }])
    const khoa = await learners.get(seedId(8))
    expect([khoa.status, khoa.suspendedUntil, khoa.suspendReason]).toEqual(['active', null, null])
  })

  it('một id: lỗi rõ ràng thay cho skipped (403 TARGET_IS_ADMIN, 409 ACCOUNT_ALREADY_SUSPENDED / NOT_SUSPENDED, 404)', async () => {
    const { learners, adminId } = make()
    const cases: [Promise<unknown>, number, string][] = [
      [learners.suspend([adminId], { days: 7, reason: 'x' }), 403, 'TARGET_IS_ADMIN'],
      [learners.suspend([seedId(8)], { days: 7, reason: 'x' }), 409, 'ACCOUNT_ALREADY_SUSPENDED'],
      [learners.unsuspend([seedId(1)]), 409, 'NOT_SUSPENDED'],
      [learners.unsuspend(['00000000-0000-4000-8000-000000000999']), 404, 'USER_NOT_FOUND'],
    ]
    for (const [p, status, code] of cases) {
      const e = await reject(p)
      expect([e.status, e.code]).toEqual([status, code])
    }
  })

  it('xóa: chuyển Chờ xóa, ngày xóa vĩnh viễn sau 30 ngày, xóa lần hai trả 409, Admin trả 403 TARGET_IS_ADMIN', async () => {
    const { learners, adminId } = make()
    const out = await learners.remove(seedId(4))
    expect(out.deletionScheduledAt).toBe(new Date(NOW + 30 * 86_400_000).toISOString())
    const u = await learners.get(seedId(4))
    expect([u.status, u.deletionScheduledAt]).toEqual(['pending_deletion', out.deletionScheduledAt])
    const again = await reject(learners.remove(seedId(4)))
    expect([again.status, again.code]).toEqual([409, 'ACCOUNT_PENDING_DELETION'])
    const admin = await reject(learners.remove(adminId))
    expect([admin.status, admin.code]).toEqual([403, 'TARGET_IS_ADMIN'])
  })

  it('đình chỉ rồi xóa tài khoản đang bị đình chỉ: bỏ ngày hết hạn và lý do', async () => {
    const { learners } = make()
    await learners.remove(seedId(8))
    const u = await learners.get(seedId(8))
    expect([u.status, u.suspendedUntil, u.suspendReason]).toEqual(['pending_deletion', null, null])
  })

  it('kho lưu vào storage và đọc lại được; reset về dữ liệu mẫu', async () => {
    const mem = new Map<string, string>()
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
    const first = createMockLearners({ now: () => NOW, storage })
    await first.learners.suspend([seedId(2)], { days: 30, reason: 'x' })
    const second = createMockLearners({ now: () => NOW, storage })
    expect((await second.learners.get(seedId(2))).status).toBe('suspended')
    second.reset()
    expect((await second.learners.get(seedId(2))).status).toBe('active')
  })
})

describe('mock Tài khoản người học: kịch bản (?mockScenario=)', () => {
  it('empty: danh sách rỗng; error: 500; forbidden: 403 ADMIN_REQUIRED', async () => {
    expect((await createMockLearners({ now: () => NOW, scenario: 'empty' }).learners.list(query())).total).toBe(0)
    const err = await reject(createMockLearners({ now: () => NOW, scenario: 'error' }).learners.list(query()))
    expect([err.status, err.code]).toEqual([500, 'INTERNAL_ERROR'])
    const forbidden = await reject(createMockLearners({ now: () => NOW, scenario: 'forbidden' }).learners.list(query()))
    expect([forbidden.status, forbidden.code]).toEqual([403, 'ADMIN_REQUIRED'])
  })
})
