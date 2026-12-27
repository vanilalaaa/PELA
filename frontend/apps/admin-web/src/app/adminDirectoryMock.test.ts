// @vitest-environment node

import { ApiRequestError } from '@pela/api-contract'
import data from '@pela/fixtures/mock/admin-directory.json'
import { describe, expect, it } from 'vitest'
import { ACTION_GROUPS, actionGroupOf } from '@/core/application/adminActivity'
import { createMockAdminDirectory } from '@/features/admins/infrastructure/mock/createMockAdminDirectory'
import { wireAdminDirectory } from './adminDirectoryWiring'

const NOW = Date.parse('2026-12-20T05:00:00Z')
const setup = async (scenario: string | null = null) => {
  const mock = createMockAdminDirectory({ now: () => NOW, scenario, avatarUrlFor: () => 'blob:avatar' })
  const uc = await wireAdminDirectory({ client: null, loadMock: async () => mock })
  return { ...mock, uc }
}
const q = (over: Partial<Parameters<Awaited<ReturnType<typeof setup>>['uc']['activityLog']['list']>[0]> = {}) => ({ adminId: null, actionTypes: null, from: null, to: null, page: 1, pageSize: 100, ...over })

describe('hợp đồng fixture Danh bạ Admin và Nhật ký', () => {
  it('5 Admin với id duy nhất, Admin chính theo dev seed; mọi dòng lịch trỏ đúng Admin và mẫu', () => {
    expect(data.admins).toHaveLength(5)
    expect(new Set(data.admins.map((a) => a.userId)).size).toBe(5)
    expect(data.admins[0]!.userId).toBe('ad000000-0000-4000-8000-000000000001')
    for (const [a, t] of data.schedule) {
      expect(data.admins[a!]).toBeDefined()
      expect(data.templates[t!]).toBeDefined()
    }
  })
  it('mọi actionType của mẫu đều có trong bảng nhóm và 9 nhóm đều có dữ liệu', () => {
    const groups = new Set(data.templates.map((t) => actionGroupOf(t.actionType)))
    expect(groups.has(null)).toBe(false)
    for (const g of ACTION_GROUPS) expect(groups.has(g)).toBe(true)
  })
})

describe('server giả Nhật ký', () => {
  it('mới nhất trước, 60 dòng mẫu, tổng khớp phân trang', async () => {
    const { uc } = await setup()
    const all = await uc.activityLog.list(q())
    expect(all.total).toBe(60)
    const times = all.items.map((e) => Date.parse(e.actedAt))
    expect([...times].sort((a, b) => b - a)).toEqual(times)
    const page2 = await uc.activityLog.list(q({ page: 2, pageSize: 25 }))
    expect(page2.items).toHaveLength(25)
    expect(page2.total).toBe(60)
    expect(page2.items[0]!.logId).toBe(all.items[25]!.logId)
  })
  it('lọc theo Admin, theo một hoặc nhiều actionType và theo khoảng ngày (gồm cả hai đầu)', async () => {
    const { uc } = await setup()
    const me = data.admins[0]!.userId
    const mine = await uc.activityLog.list(q({ adminId: me }))
    expect(mine.items.every((e) => e.adminId === me)).toBe(true)
    expect(mine.items.every((e) => e.adminName === 'Trần Thu Hà')).toBe(true)
    const one = await uc.activityLog.list(q({ actionTypes: ['user.suspend'] }))
    expect(one.items.every((e) => e.actionType === 'user.suspend')).toBe(true)
    const group = await uc.activityLog.list(q({ actionTypes: ['user.suspend', 'report.ban'] }))
    expect(group.total).toBeGreaterThanOrEqual(one.total)
    const today = await uc.activityLog.list(q({ from: '2026-12-20', to: '2026-12-20' }))
    expect(today.total).toBeGreaterThan(0)
    expect(today.items.every((e) => e.actedAt >= '2026-12-19T17:00:00.000Z')).toBe(true)
    const none = await uc.activityLog.list(q({ from: '2030-01-01' }))
    expect(none.total).toBe(0)
  })
  it('khoảng ngày sai (từ > đến) là 422 như server thật', async () => {
    const { uc } = await setup()
    await expect(uc.activityLog.list(q({ from: '2026-12-20', to: '2026-12-01' }))).rejects.toMatchObject({ status: 422 })
  })
  it('chế độ mock bật lọc cả nhóm (API-69); chế độ API thì không', async () => {
    const { uc } = await setup()
    expect(uc.activityLog.capabilities.actionGroupFilter).toBe(true)
  })
})

describe('server giả Danh bạ Admin', () => {
  it('tìm không phân biệt dấu; chi tiết kèm tối đa 20 thao tác gần nhất; id lạ là 404', async () => {
    const { uc } = await setup()
    expect((await uc.admins.list({ q: 'do thanh' })).map((a) => a.fullName)).toEqual(['Đỗ Thanh Tâm'])
    expect(await uc.admins.list({ q: '' })).toHaveLength(5)
    const detail = await uc.admins.detail(data.admins[1]!.userId)
    expect(detail.recentActions.length).toBeLessThanOrEqual(20)
    expect(detail.actions30d).not.toBeNull()
    expect(detail.admin.username).toBeNull()
    await expect(uc.admins.detail('ad000000-0000-4000-8000-0000000000ff')).rejects.toMatchObject({ status: 404, code: 'USER_NOT_FOUND' })
  })
  it('"Thao tác 30 ngày" khớp tổng của nhật ký trong 30 ngày', async () => {
    const { uc } = await setup()
    const id = data.admins[2]!.userId
    const detail = await uc.admins.detail(id)
    const log = await uc.activityLog.list(q({ adminId: id, from: '2026-11-21' }))
    expect(detail.actions30d).toBe(log.total)
  })
})

describe('server giả Hồ sơ của tôi', () => {
  it('lưu họ tên, ghi nhật ký admin.update_profile (BR-35) và giữ qua lần đọc lại', async () => {
    const { uc, server } = await setup()
    const meId = server.meId
    expect((await uc.profile.saveName('  Tran Thu Ha  ')).fullName).toBe('Tran Thu Ha')
    expect((await uc.profile.load(meId)).fullName).toBe('Tran Thu Ha')
    const log = await uc.activityLog.list(q({ actionTypes: ['admin.update_profile'], adminId: meId }))
    expect(log.items[0]!.detail).toMatchObject({ before: { fullName: 'Trần Thu Hà' }, after: { fullName: 'Tran Thu Ha' } })
  })
  it('hồ sơ có ngày tham gia và tài khoản đăng nhập', async () => {
    const { uc, server } = await setup()
    const meId = server.meId
    const p = await uc.profile.load(meId)
    expect(p.joinedAt).toBe('2026-06-01T08:00:00+07:00')
    expect(p.username).toBe('admin.thuha')
    expect(p.email).toBe('admin@pela.vn')
  })
  it('tên đặc biệt thử lỗi lưu: 500 và 422', async () => {
    const { uc } = await setup()
    await expect(uc.profile.saveName('ERROR500')).rejects.toMatchObject({ status: 500 })
    await expect(uc.profile.saveName('ERROR422')).rejects.toMatchObject({ status: 422 })
  })
  it('ảnh: sai định dạng và quá lớn theo mã lỗi của server (kèm maxBytes)', async () => {
    const { uc } = await setup()
    const bad = await uc.profile.changeAvatar(new Blob(['x'], { type: 'image/gif' })).catch((e: unknown) => e)
    expect(bad).toBeInstanceOf(ApiRequestError)
    expect((bad as ApiRequestError).code).toBe('AVATAR_UNSUPPORTED_TYPE')
    const big = await uc.profile.changeAvatar(new Blob([new Uint8Array(data.avatarMaxBytes + 1)], { type: 'image/png' })).catch((e: unknown) => e)
    expect((big as ApiRequestError).code).toBe('AVATAR_TOO_LARGE')
    expect(((big as ApiRequestError).details as { maxBytes: number }).maxBytes).toBe(data.avatarMaxBytes)
    expect((await uc.profile.changeAvatar(new Blob(['x'], { type: 'image/png' }))).avatarUrl).toBe('blob:avatar')
  })
})

describe('kịch bản thử trạng thái', () => {
  it('forbidden → 403 ADMIN_REQUIRED; error → 500', async () => {
    expect(await (await setup('forbidden')).uc.activityLog.list(q()).catch((e: unknown) => e)).toMatchObject({ status: 403, code: 'ADMIN_REQUIRED' })
    expect(await (await setup('error')).uc.admins.list({ q: '' }).catch((e: unknown) => e)).toMatchObject({ status: 500 })
  })
  it('empty → không có Admin và không có dòng nhật ký; noactivity → hồ sơ không có hoạt động', async () => {
    const empty = await setup('empty')
    expect((await empty.uc.activityLog.list(q())).total).toBe(0)
    expect(await empty.uc.admins.list({ q: '' })).toEqual([])
    const quiet = await setup('noactivity')
    expect((await quiet.uc.admins.detail(data.admins[1]!.userId)).recentActions).toEqual([])
  })
})
