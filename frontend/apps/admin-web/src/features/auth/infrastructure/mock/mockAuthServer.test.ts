import adminAuth from '@pela/fixtures/mock/admin-auth.json'
import { describe, expect, it } from 'vitest'
import { createMockAuthServer } from './mockAuthServer'

const NOW = Date.parse('2026-12-01T00:00:00Z')
const PW = adminAuth.password
const call = (server: ReturnType<typeof createMockAuthServer>, path: string, init: RequestInit = {}) => server.fetch(new Request(`http://x/v1${path}`, init))
const login = (server: ReturnType<typeof createMockAuthServer>, email: string, password = PW) =>
  call(server, '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })

describe('server giả xác thực', () => {
  it('E3: lockedUntil giữ nguyên giữa các lần thử, tính lại khi hết hạn', async () => {
    let t = NOW
    const server = createMockAuthServer({ now: () => t })
    const lockedUntil = async () => ((await (await login(server, 'locked@pela.vn')).json()) as { error: { details: { lockedUntil: string } } }).error.details.lockedUntil
    const first = await lockedUntil()
    expect(Date.parse(first)).toBe(NOW + 15 * 60_000)
    t = NOW + 5 * 60_000
    expect(await lockedUntil()).toBe(first)
    t = NOW + 16 * 60_000
    expect(Date.parse(await lockedUntil())).toBe(t + 15 * 60_000)
  })
  it('mọi phản hồi có header Date theo đồng hồ giả (để đo lệch giờ)', async () => {
    const res = await login(createMockAuthServer({ now: () => NOW }), 'admin@pela.vn')
    expect(res.headers.get('Date')).toBe(new Date(NOW).toUTCString())
  })
  it('GET /admin/me không có token hoặc token lạ → 401; refresh token lạ → 401 INVALID_REFRESH_TOKEN', async () => {
    const server = createMockAuthServer()
    expect((await call(server, '/admin/me')).status).toBe(401)
    expect((await call(server, '/admin/me', { headers: { Authorization: 'Bearer abc' } })).status).toBe(401)
    const res = await call(server, '/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: 'abc' }) })
    expect([res.status, ((await res.json()) as { error: { code: string } }).error.code]).toEqual([401, 'INVALID_REFRESH_TOKEN'])
  })
  it('refresh hợp lệ cấp cặp token mới; đăng xuất trả 204', async () => {
    const server = createMockAuthServer()
    const tokens = (await (await login(server, 'admin@pela.vn')).json()) as { refreshToken: string }
    const res = await call(server, '/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: tokens.refreshToken }) })
    expect(res.status).toBe(200)
    expect((await call(server, '/auth/logout', { method: 'POST' })).status).toBe(204)
  })
})
