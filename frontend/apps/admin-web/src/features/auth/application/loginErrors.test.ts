import { ApiRequestError } from '@pela/api-contract'
import { describe, expect, it } from 'vitest'
import { clearsPassword, mapLoginError, normalizeEmail } from './loginErrors'
import { NotAdminError } from './types'

const err = (status: number, code: string, details?: unknown, retryAfterSec: number | null = null) =>
  new ApiRequestError(status, code, 'x', details, retryAfterSec)

describe('mapLoginError', () => {
  it('E1: sai email hoặc mật khẩu', () => {
    expect(mapLoginError(err(401, 'INVALID_CREDENTIALS'))).toEqual({ kind: 'invalidCredentials' })
  })
  it('E2: không phải Admin (ADMIN_REQUIRED hoặc NotAdminError)', () => {
    expect(mapLoginError(err(403, 'ADMIN_REQUIRED'))).toEqual({ kind: 'notAdmin' })
    expect(mapLoginError(new NotAdminError())).toEqual({ kind: 'notAdmin' })
  })
  it('E3: tạm khóa, lấy lockedUntil; thiếu hoặc sai thì null', () => {
    expect(mapLoginError(err(423, 'ACCOUNT_LOCKED', { lockedUntil: '2026-12-01T00:15:00Z' }))).toEqual({ kind: 'locked', until: '2026-12-01T00:15:00Z' })
    expect(mapLoginError(err(423, 'ACCOUNT_LOCKED'))).toEqual({ kind: 'locked', until: null })
    expect(mapLoginError(err(423, 'ACCOUNT_LOCKED', { lockedUntil: 'sai' }))).toEqual({ kind: 'locked', until: null })
  })
  it('không hoạt động: đình chỉ, chờ xóa, chưa xác minh', () => {
    for (const code of ['ACCOUNT_SUSPENDED', 'ACCOUNT_PENDING_DELETION', 'EMAIL_NOT_VERIFIED']) {
      expect(mapLoginError(err(403, code))).toEqual({ kind: 'inactive' })
    }
  })
  it('429: có và không có Retry-After', () => {
    expect(mapLoginError(err(429, 'TOO_MANY_REQUESTS', undefined, 30))).toEqual({ kind: 'tooMany', retryAfterSec: 30 })
    expect(mapLoginError(err(429, 'TOO_MANY_REQUESTS'))).toEqual({ kind: 'tooMany', retryAfterSec: null })
  })
  it('mất mạng và lỗi máy chủ', () => {
    expect(mapLoginError(err(0, 'NETWORK_ERROR'))).toEqual({ kind: 'network' })
    expect(mapLoginError(err(0, 'TIMEOUT'))).toEqual({ kind: 'network' })
    for (const s of [500, 502, 503]) expect(mapLoginError(err(s, 'X'))).toEqual({ kind: 'server' })
  })
  it('lỗi lạ', () => {
    expect(mapLoginError(err(418, 'TEAPOT'))).toEqual({ kind: 'unknown' })
    expect(mapLoginError(new Error('boom'))).toEqual({ kind: 'unknown' })
    expect(mapLoginError('x')).toEqual({ kind: 'unknown' })
  })
  it('chỉ mất mạng và lỗi máy chủ giữ nguyên ô mật khẩu', () => {
    expect(clearsPassword({ kind: 'invalidCredentials' })).toBe(true)
    for (const kind of ['network', 'server', 'inactive', 'unknown', 'notAdmin'] as const) expect(clearsPassword({ kind })).toBe(false)
    expect(clearsPassword({ kind: 'locked', until: null })).toBe(false)
    expect(clearsPassword({ kind: 'tooMany', retryAfterSec: 30 })).toBe(false)
    expect(normalizeEmail('  Admin@PELA.vn ')).toBe('admin@pela.vn')
  })
})
