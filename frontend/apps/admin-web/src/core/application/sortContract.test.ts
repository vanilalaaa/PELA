import { describe, expect, expectTypeOf, it } from 'vitest'
import { sanitizeSort, sortFields, type SortFieldOf } from './sortContract'

describe('sortContract', () => {
  it('SortFieldOf rút tên trường từ enum field:dir của openapi', () => {
    expectTypeOf<SortFieldOf<'createdAt:asc' | 'createdAt:desc' | 'title:asc'>>().toEqualTypeOf<'createdAt' | 'title'>()
    // `sort` chỉ là `string` (chưa có enum) thì không rút được trường: phải khai tay kèm trích openapi.
    expectTypeOf<SortFieldOf<string>>().toEqualTypeOf<never>()
  })

  it('sortFields trả đúng các khóa đã khai', () => {
    expect(sortFields<'a' | 'b'>({ a: true, b: true })).toEqual(['a', 'b'])
  })

  it('sanitizeSort giữ trường hợp lệ, bỏ trường lạ và hướng sai', () => {
    const allowed = ['fullName', 'createdAt'] as const
    expect(sanitizeSort({ field: 'fullName', dir: 'asc' }, allowed)).toEqual({ field: 'fullName', dir: 'asc' })
    expect(sanitizeSort({ field: 'lessonsCompleted', dir: 'desc' }, allowed)).toBeNull()
    expect(sanitizeSort({ field: 'fullName', dir: 'up' as 'asc' }, allowed)).toBeNull()
    expect(sanitizeSort(null, allowed)).toBeNull()
  })
})
