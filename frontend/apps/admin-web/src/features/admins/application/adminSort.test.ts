import { describe, expect, it } from 'vitest'
import { loginAccountOf, sortAdmins } from './adminSort'
import type { AdminAccount } from './types'

const mk = (fullName: string, joinedAt: string): AdminAccount => ({ userId: fullName, fullName, email: null, username: null, avatarUrl: null, status: 'active', joinedAt })
const items = [mk('Tâm', '2026-09-10T00:00:00Z'), mk('Hà', '2026-06-01T00:00:00Z'), mk('Khoa', '2026-06-01T00:00:00Z')]

describe('sortAdmins', () => {
  it('theo ngày tham gia tăng dần; bằng nhau thì theo họ tên', () => {
    expect(sortAdmins(items, { field: 'joinedAt', dir: 'asc' }).map((a) => a.fullName)).toEqual(['Hà', 'Khoa', 'Tâm'])
  })
  it('giảm dần và theo họ tên (tiếng Việt)', () => {
    expect(sortAdmins(items, { field: 'joinedAt', dir: 'desc' }).map((a) => a.fullName)).toEqual(['Tâm', 'Khoa', 'Hà'])
    expect(sortAdmins(items, { field: 'fullName', dir: 'asc' }).map((a) => a.fullName)).toEqual(['Hà', 'Khoa', 'Tâm'])
  })
  it('không đổi mảng gốc', () => {
    const copy = [...items]
    sortAdmins(items, { field: 'fullName', dir: 'desc' })
    expect(items).toEqual(copy)
  })
})

describe('loginAccountOf', () => {
  it('username nếu có, không thì email, không có gì thì rỗng', () => {
    expect(loginAccountOf({ username: 'admin.ha', email: 'a@x' })).toBe('admin.ha')
    expect(loginAccountOf({ username: '  ', email: 'a@x' })).toBe('a@x')
    expect(loginAccountOf({ username: null, email: null })).toBe('')
  })
})
