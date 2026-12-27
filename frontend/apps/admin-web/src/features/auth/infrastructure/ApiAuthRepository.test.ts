import { createPelaClient } from '@pela/api-contract'
import { describe, expect, it, vi } from 'vitest'
import { createApiAuthRepository } from './ApiAuthRepository'

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

function repoWith(fetchFn: (r: Request) => Promise<Response>) {
  return createApiAuthRepository(createPelaClient('http://api.test/v1', [], { fetch: fetchFn as typeof fetch }))
}

describe('ApiAuthRepository', () => {
  it('login: POST /auth/login, trả cặp token', async () => {
    const fetchFn = vi.fn(async (r: Request) => {
      expect(r.url).toBe('http://api.test/v1/auth/login')
      expect(await r.json()).toEqual({ email: 'a@pela.vn', password: 'x' })
      return json(200, { accessToken: 'A', refreshToken: 'R', expiresIn: 3600, tokenType: 'bearer' })
    })
    await expect(repoWith(fetchFn).login('a@pela.vn', 'x')).resolves.toEqual({ accessToken: 'A', refreshToken: 'R' })
  })
  it('login lỗi: ApiRequestError theo khuôn, kèm details và Retry-After', async () => {
    const repo = repoWith(async () => json(423, { error: { code: 'ACCOUNT_LOCKED', message: 'x', details: { lockedUntil: '2026-12-01T00:15:00Z' } } }, { 'Retry-After': '120' }))
    await expect(repo.login('a', 'b')).rejects.toMatchObject({ status: 423, code: 'ACCOUNT_LOCKED', details: { lockedUntil: '2026-12-01T00:15:00Z' }, retryAfterSec: 120 })
  })
  it('mất mạng (fetch reject) → status 0', async () => {
    const repo = repoWith(async () => Promise.reject(new TypeError('Failed to fetch')))
    await expect(repo.login('a', 'b')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
  })
  it('getMe: GET /admin/me, ép avatarUrl thiếu thành null', async () => {
    const repo = repoWith(async (r) => {
      expect(r.url).toBe('http://api.test/v1/admin/me')
      return json(200, { userId: 'u', email: 'a@pela.vn', fullName: 'A', role: 'admin', status: 'active', timezone: 'Asia/Ho_Chi_Minh' })
    })
    await expect(repo.getMe()).resolves.toEqual({ userId: 'u', email: 'a@pela.vn', fullName: 'A', avatarUrl: null, role: 'admin', status: 'active' })
  })
  it('getMe: avatarUrl là URL ký tạm thì dùng luôn, không gọi thêm', async () => {
    const fetchFn = vi.fn(async () => json(200, { userId: 'u', email: 'a@pela.vn', fullName: 'A', avatarUrl: 'https://x.supabase.co/storage/v1/object/sign/avatars/u/a.jpg?token=t', role: 'admin', status: 'active', timezone: 'Asia/Ho_Chi_Minh' }))
    await expect(repoWith(fetchFn).getMe()).resolves.toMatchObject({ avatarUrl: 'https://x.supabase.co/storage/v1/object/sign/avatars/u/a.jpg?token=t' })
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })
  it('getMe (API-95): avatarUrl là đường dẫn tệp chưa ký thì lấy URL ký tạm từ GET /admin/admins/{id}', async () => {
    const urls: string[] = []
    const repo = repoWith(async (r) => {
      urls.push(r.url)
      if (r.url.endsWith('/admin/me')) return json(200, { userId: 'u', email: 'a@pela.vn', fullName: 'A', avatarUrl: 'u/a.jpg', role: 'admin', status: 'active', timezone: 'Asia/Ho_Chi_Minh' })
      return json(200, { admin: { userId: 'u', email: 'a@pela.vn', fullName: 'A', username: null, avatarUrl: 'https://x.supabase.co/sign/u/a.jpg?token=t', role: 'admin', status: 'active', createdAt: '2026-12-24T00:00:00Z' }, recentActivity: [] })
    })
    await expect(repo.getMe()).resolves.toMatchObject({ avatarUrl: 'https://x.supabase.co/sign/u/a.jpg?token=t' })
    expect(urls).toEqual(['http://api.test/v1/admin/me', 'http://api.test/v1/admin/admins/u'])
  })
  it('getMe (API-95): không lấy được URL ký tạm thì avatarUrl null (Topbar hiện chữ cái), không làm hỏng đăng nhập', async () => {
    const repo = repoWith(async (r) =>
      r.url.endsWith('/admin/me') ? json(200, { userId: 'u', email: 'a@pela.vn', fullName: 'A', avatarUrl: 'u/a.jpg', role: 'admin', status: 'active', timezone: 'Asia/Ho_Chi_Minh' }) : json(500, { error: { code: 'INTERNAL_ERROR', message: 'x' } }),
    )
    await expect(repo.getMe()).resolves.toMatchObject({ userId: 'u', avatarUrl: null })
  })
  it('getMe 403 ADMIN_REQUIRED', async () => {
    const repo = repoWith(async () => json(403, { error: { code: 'ADMIN_REQUIRED', message: 'x' } }))
    await expect(repo.getMe()).rejects.toMatchObject({ status: 403, code: 'ADMIN_REQUIRED' })
  })
  it('logout: POST /auth/logout, 204 là xong', async () => {
    const fetchFn = vi.fn(async (r: Request) => {
      expect(r.url).toBe('http://api.test/v1/auth/logout')
      expect(await r.json()).toEqual({ allDevices: false })
      return new Response(null, { status: 204 })
    })
    await expect(repoWith(fetchFn).logout()).resolves.toBeUndefined()
  })
})
