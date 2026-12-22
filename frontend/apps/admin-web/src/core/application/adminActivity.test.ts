import { describe, expect, it } from 'vitest'
import {
  ACTION_GROUPS,
  ACTION_TYPES,
  actionGroupOf,
  actionTypeKey,
  actionTypesOf,
  groupFilterValue,
  resolveActionFilter,
  shortId,
  toActivityEntry,
  toDetailView,
} from './adminActivity'

describe('bảng ánh xạ actionType ↔ nhóm', () => {
  it('mỗi actionType duy nhất và thuộc đúng một trong 9 nhóm; mỗi nhóm có ít nhất một loại', () => {
    expect(new Set(ACTION_TYPES.map((a) => a.type)).size).toBe(ACTION_TYPES.length)
    for (const a of ACTION_TYPES) expect(ACTION_GROUPS).toContain(a.group)
    for (const g of ACTION_GROUPS) expect(actionTypesOf(g).length).toBeGreaterThan(0)
    expect(ACTION_GROUPS).toHaveLength(9)
  })

  it('nhóm của từng loại theo ADMIN-FLOW-12', () => {
    expect(actionGroupOf('user.suspend')).toBe('suspend')
    expect(actionGroupOf('report.ban')).toBe('suspend')
    expect(actionGroupOf('user.unsuspend')).toBe('unsuspend')
    expect(actionGroupOf('topic.publish')).toBe('publish')
    expect(actionGroupOf('question.retire')).toBe('retire')
    expect(actionGroupOf('report.ignore')).toBe('ignoreReport')
    expect(actionGroupOf('app_report.resolve')).toBe('resolveReport')
    expect(actionGroupOf('user.delete')).toBe('delete')
    expect(actionGroupOf('loai.la')).toBeNull()
  })

  it('khóa i18n thay dấu chấm bằng gạch dưới', () => {
    expect(actionTypeKey('app_report.resolve')).toBe('app_report_resolve')
  })
})

describe('resolveActionFilter', () => {
  it('một actionType cụ thể luôn gửi đúng một giá trị', () => {
    expect(resolveActionFilter('user.suspend', false)).toEqual(['user.suspend'])
    expect(resolveActionFilter('user.suspend', true)).toEqual(['user.suspend'])
  })
  it('chọn cả nhóm chỉ được khi server hỗ trợ lọc theo nhóm (API-69)', () => {
    expect(resolveActionFilter(groupFilterValue('suspend'), false)).toBeNull()
    expect(resolveActionFilter(groupFilterValue('suspend'), true)).toEqual(['user.suspend', 'report.ban'])
    expect(resolveActionFilter('group:khong-co', true)).toBeNull()
  })
  it('rỗng → không lọc', () => {
    expect(resolveActionFilter(null, true)).toBeNull()
  })
})

describe('shortId', () => {
  it('rút gọn id dài, giữ id ngắn, rỗng thì rỗng', () => {
    expect(shortId('5a3d0000-0000-4000-8000-000000000007')).toBe('5a3d0000')
    expect(shortId('12345')).toBe('12345')
    expect(shortId(null)).toBe('')
  })
})

describe('toDetailView', () => {
  it('đọc before/after và lý do, bỏ các trường không đổi', () => {
    const view = toDetailView({ before: { status: 'active', level: 'A1' }, after: { status: 'suspended', level: 'A1' }, reason: 'Vi pham' })
    expect(view.changes).toEqual([{ field: 'status', before: 'active', after: 'suspended' }])
    expect(view.reason).toBe('Vi pham')
    expect(view.rows).toEqual([])
  })
  it('trường chỉ có ở một phía: phía kia là null', () => {
    const view = toDetailView({ before: {}, after: { title: 'A' } })
    expect(view.changes).toEqual([{ field: 'title', before: null, after: 'A' }])
  })
  it('hình dạng đề xuất ở API-70: changes [{field, before, after}]', () => {
    const view = toDetailView({ changes: [{ field: 'name', before: 'a', after: 'b' }], reason: '  ' })
    expect(view.changes).toEqual([{ field: 'name', before: 'a', after: 'b' }])
    expect(view.reason).toBeNull()
  })
  it('không có before/after/lý do: danh sách khóa–giá trị của detail', () => {
    const view = toDetailView({ count: 3, ids: ['a', 'b'], note: null })
    expect(view.changes).toEqual([])
    expect(view.rows).toEqual([
      { key: 'count', value: '3' },
      { key: 'ids', value: '["a","b"]' },
      { key: 'note', value: '' },
    ])
  })
  it('luôn hiện các khóa còn lại ngoài before/after/changes/reason (vd. ragCacheExpired, duplicates)', () => {
    const view = toDetailView({ before: { status: 'active' }, after: { status: 'retired' }, ragCacheExpired: 3 })
    expect(view.changes).toEqual([{ field: 'status', before: 'active', after: 'retired' }])
    expect(view.rows).toEqual([{ key: 'ragCacheExpired', value: '3' }])
    const created = toDetailView({ after: { level: 'A1' }, duplicates: ['q1'], reason: 'x' })
    expect(created.rows).toEqual([{ key: 'duplicates', value: '["q1"]' }])
    const changed = toDetailView({ changes: [{ field: 'a', before: 1, after: 2 }], note: 'n' })
    expect(changed.rows).toEqual([{ key: 'note', value: 'n' }])
  })
  it('lý do rỗng không hiện thành dòng khóa–giá trị', () => {
    expect(toDetailView({ before: { a: 1 }, after: { a: 2 }, reason: ' ' }).rows).toEqual([])
  })
  it('detail rỗng: không có gì để hiện', () => {
    expect(toDetailView({})).toEqual({ changes: [], reason: null, rows: [] })
  })
})

describe('toActivityEntry', () => {
  it('đổi null/undefined về null và detail về object', () => {
    const e = toActivityEntry({ logId: 'l', adminId: 'a', actionType: 'user.suspend', targetEntity: 'user', actedAt: '2026-12-01T00:00:00Z' })
    expect(e).toMatchObject({ adminName: null, targetId: null, detail: {} })
  })
})
