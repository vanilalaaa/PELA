import { describe, expect, it } from 'vitest'
import { loginSchema } from './loginSchema'

const issue = (input: unknown) => {
  const r = loginSchema.safeParse(input)
  return r.success ? [] : r.error.issues.map((i) => `${String(i.path[0])}:${i.message}`)
}

describe('loginSchema', () => {
  it('email và mật khẩu hợp lệ', () => {
    expect(issue({ email: 'admin@pela.vn', password: 'x' })).toEqual([])
  })
  it('email bắt buộc, kể cả chỉ có khoảng trắng', () => {
    expect(issue({ email: '', password: 'x' })).toEqual(['email:emailRequired'])
    expect(issue({ email: '   ', password: 'x' })).toEqual(['email:emailRequired'])
  })
  it('email sai định dạng', () => {
    for (const email of ['abc', 'a@', '@b.vn', 'a b@c.vn']) expect(issue({ email, password: 'x' })).toEqual(['email:emailInvalid'])
  })
  it('cắt khoảng trắng hai đầu email', () => {
    const r = loginSchema.parse({ email: '  admin@pela.vn ', password: 'x' })
    expect(r.email).toBe('admin@pela.vn')
  })
  it('mật khẩu bắt buộc; không kiểm độ mạnh', () => {
    expect(issue({ email: 'a@b.vn', password: '' })).toEqual(['password:passwordRequired'])
    expect(issue({ email: 'a@b.vn', password: '1' })).toEqual([])
  })
  it('báo cả hai lỗi khi cùng trống', () => {
    expect(issue({ email: '', password: '' })).toEqual(['email:emailRequired', 'password:passwordRequired'])
  })
})
