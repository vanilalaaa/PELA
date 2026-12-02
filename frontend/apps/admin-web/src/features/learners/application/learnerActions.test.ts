import { describe, expect, it } from 'vitest'
import { canDelete, canSuspend, canUnsuspend, hasActions, matchesEmail, partition } from './learnerActions'

const s = (status: 'active' | 'suspended' | 'pending_deletion') => ({ status })

describe('learnerActions', () => {
  it('đang hoạt động: đình chỉ và xóa, không gỡ', () => {
    expect([canSuspend(s('active')), canUnsuspend(s('active')), canDelete(s('active'))]).toEqual([true, false, true])
  })
  it('đang bị đình chỉ: gỡ và xóa, không đình chỉ lại (tránh rút ngắn đình chỉ vĩnh viễn)', () => {
    expect([canSuspend(s('suspended')), canUnsuspend(s('suspended')), canDelete(s('suspended'))]).toEqual([false, true, true])
  })
  it('chờ xóa: chỉ xem, không có thao tác nào', () => {
    expect([canSuspend(s('pending_deletion')), canUnsuspend(s('pending_deletion')), canDelete(s('pending_deletion')), hasActions(s('pending_deletion'))]).toEqual([false, false, false, false])
    expect(hasActions(s('active'))).toBe(true)
  })
  it('partition tách hợp lệ và bỏ qua, giữ thứ tự', () => {
    const rows = [{ id: 1, ...s('active') }, { id: 2, ...s('suspended') }, { id: 3, ...s('pending_deletion') }, { id: 4, ...s('active') }]
    const { eligible, skipped } = partition(rows, canSuspend)
    expect(eligible.map((r) => r.id)).toEqual([1, 4])
    expect(skipped.map((r) => r.id)).toEqual([2, 3])
  })

  it('matchesEmail: khớp đúng email, bỏ khoảng trắng hai đầu, không phân biệt hoa thường; sai một ký tự thì không khớp', () => {
    expect(matchesEmail('learner1@pela.local', 'learner1@pela.local')).toBe(true)
    expect(matchesEmail('  Learner1@PELA.local ', 'learner1@pela.local')).toBe(true)
    expect(matchesEmail('learner1@pela.loca', 'learner1@pela.local')).toBe(false)
    expect(matchesEmail('learner2@pela.local', 'learner1@pela.local')).toBe(false)
    expect(matchesEmail('', '')).toBe(false)
    expect(matchesEmail('', 'a@b.c')).toBe(false)
  })
})
