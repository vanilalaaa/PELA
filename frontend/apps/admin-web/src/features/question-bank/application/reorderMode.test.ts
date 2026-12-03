import { describe, expect, it } from 'vitest'
import { isOrderableFilter, REORDER_MAX, reorderMode } from './reorderMode'

const ok = { topic: 'Travel', cefrLevel: 'A2', status: 'published', q: '' }

describe('reorderMode', () => {
  it('đủ bốn điều kiện → bật', () => expect(reorderMode(ok, 12)).toEqual({ enabled: true }))
  it('biên 50 bật, 51 tắt kèm giải thích', () => {
    expect(reorderMode(ok, REORDER_MAX)).toEqual({ enabled: true })
    expect(reorderMode(ok, REORDER_MAX + 1)).toEqual({ enabled: false, hint: 'tooMany' })
  })
  it('thiếu topic hoặc level → gợi ý chọn topic và level (ưu tiên trước)', () => {
    expect(reorderMode({ ...ok, topic: null }, 5)).toEqual({ enabled: false, hint: 'needTopicLevel' })
    expect(reorderMode({ ...ok, cefrLevel: null }, 5)).toEqual({ enabled: false, hint: 'needTopicLevel' })
    expect(reorderMode({ topic: null, cefrLevel: null, status: null, q: 'abc' }, 500)).toEqual({ enabled: false, hint: 'needTopicLevel' })
  })
  it('trạng thái khác Đang dùng (hoặc không lọc) → gợi ý chọn Đang dùng', () => {
    expect(reorderMode({ ...ok, status: 'retired' }, 5)).toEqual({ enabled: false, hint: 'needPublished' })
    expect(reorderMode({ ...ok, status: null }, 5)).toEqual({ enabled: false, hint: 'needPublished' })
  })
  it('có từ khóa tìm kiếm (kể cả khoảng trắng không tính) → gợi ý xóa từ khóa', () => {
    expect(reorderMode({ ...ok, q: 'abc' }, 5)).toEqual({ enabled: false, hint: 'needNoSearch' })
    expect(reorderMode({ ...ok, q: '   ' }, 5)).toEqual({ enabled: true })
  })
  it('isOrderableFilter không xét tổng', () => {
    expect(isOrderableFilter(ok)).toBe(true)
    expect(isOrderableFilter({ ...ok, q: 'x' })).toBe(false)
  })
})
