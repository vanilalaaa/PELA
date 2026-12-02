import { describe, expect, it } from 'vitest'
import { loginUrl, safeRedirect } from './safeRedirect'

describe('safeRedirect', () => {
  it('nhận đường dẫn nội bộ, giữ query và hash', () => {
    expect(safeRedirect('/learners')).toBe('/learners')
    expect(safeRedirect('/learners?status=suspended&page=2')).toBe('/learners?status=suspended&page=2')
    expect(safeRedirect('/reports?report=r-1#top')).toBe('/reports?report=r-1#top')
    expect(safeRedirect('/question-bank/listening/abc')).toBe('/question-bank/listening/abc')
  })
  it('rỗng hoặc thiếu → "/"', () => {
    for (const v of [null, undefined, '']) expect(safeRedirect(v)).toBe('/')
  })
  it.each([
    'https://evil.com',
    'http://evil.com/x',
    '//evil.com',
    '///evil.com',
    '/\\evil.com',
    '\\\\evil.com',
    'javascript:alert(1)',
    'evil.com',
    'learners',
    '/%2f%2fevil.com',
    '/%5cevil.com',
    '/learners\n/evil',
    '/%0d%0aSet-Cookie:x=1',
    '/%E0%A4%A',
  ])('từ chối %j', (v) => {
    expect(safeRedirect(v)).toBe('/')
  })
  it('từ chối /login và /403 để không lặp', () => {
    for (const v of ['/login', '/login?redirect=%2Flearners', '/login/x', '/403', '/403?x=1']) expect(safeRedirect(v)).toBe('/')
  })
  it('đường dẫn bắt đầu giống login nhưng khác thì nhận', () => {
    expect(safeRedirect('/loginhistory')).toBe('/loginhistory')
  })
})

describe('loginUrl', () => {
  it('có đích hợp lệ thì kèm redirect đã mã hóa', () => {
    expect(loginUrl('/learners?page=2')).toBe('/login?redirect=%2Flearners%3Fpage%3D2')
  })
  it('đích không hợp lệ hoặc là trang chủ → /login trơn', () => {
    expect(loginUrl('//evil.com')).toBe('/login')
    expect(loginUrl('/')).toBe('/login')
    expect(loginUrl(undefined)).toBe('/login')
  })
})
