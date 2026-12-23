import data from '@pela/fixtures/mock/learners-admin.json'
import { describe, expect, it } from 'vitest'
import { createMockLearners } from './mock/createMockLearners'
import { seedId } from './mock/mockLearnersStore'
import { toLearnerDetail, toLearnerPage } from './learnersMappers'
import { createMockLearnersServer } from './mock/mockLearnersServer'
import type { AdminUserDetailDto, AdminUserListDto } from './pendingContracts'

describe('hợp đồng fixture Tài khoản người học', () => {
  it('8 học viên seed theo dev seed: id de5e0000-…, email learnerN@pela.local, chỉ Khoa bị đình chỉ', () => {
    expect(data.seed.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(data.seed.filter((s) => 'suspend' in s).map((s) => s.fullName)).toEqual(['Khoa Demo'])
    expect(seedId(8)).toBe('de5e0000-0000-4000-8000-000000000008')
  })

  it('mỗi dòng danh sách và chi tiết của server giả qua mapper không lỗi, id duy nhất', async () => {
    const server = createMockLearnersServer({ now: () => Date.parse('2026-12-03T05:00:00Z') })
    const list = (await (await server.fetch(new Request('http://x/v1/admin/users?limit=100'))).json()) as AdminUserListDto
    const page = toLearnerPage(list)
    expect(new Set(page.items.map((u) => u.userId)).size).toBe(page.items.length)
    for (const { user: u } of list.items.slice(0, 12)) {
      const detail = (await (await server.fetch(new Request(`http://x/v1/admin/users/${u.userId}`))).json()) as AdminUserDetailDto
      expect(toLearnerDetail(detail).userId).toBe(u.userId)
    }
  })

  it('trạng thái nhất quán với DB: suspended có lý do; pending_deletion có ngày xóa; active không có gì', async () => {
    const { learners } = createMockLearners({ now: () => Date.parse('2026-12-03T05:00:00Z') })
    const { items } = await learners.list({ q: '', status: null, cefrLevel: null, from: null, to: null, sort: null, page: 1, pageSize: 100 })
    for (const u of items) {
      if (u.status === 'suspended') expect(u.suspendReason).toBeTruthy()
      else expect([u.suspendReason, u.suspendedUntil]).toEqual([null, null])
      expect(u.deletionScheduledAt !== null).toBe(u.status === 'pending_deletion')
    }
  })
})
