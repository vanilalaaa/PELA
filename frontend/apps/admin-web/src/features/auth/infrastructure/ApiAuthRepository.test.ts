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
