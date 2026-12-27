import { ApiRequestError } from '@pela/api-contract'
import { describe, expect, it } from 'vitest'
import { canRetryAvatar, mapProfileError } from './profileErrors'
import { profileSchema } from './profileSchema'

const err = (status: number, code: string, details?: unknown) => new ApiRequestError(status, code, code, details)

describe('mapProfileError', () => {
  it('ảnh quá lớn lấy giới hạn từ details.maxBytes của server', () => {
    expect(mapProfileError(err(422, 'AVATAR_TOO_LARGE', { maxBytes: 5242880 }))).toEqual({ kind: 'avatarTooLarge', maxMb: 5 })
    expect(mapProfileError(err(422, 'AVATAR_TOO_LARGE'))).toEqual({ kind: 'avatarTooLarge', maxMb: null })
  })
  it('định dạng ảnh, lỗi kiểm tra, mạng, máy chủ, quyền', () => {
    expect(mapProfileError(err(422, 'AVATAR_UNSUPPORTED_TYPE')).kind).toBe('avatarUnsupported')
    expect(mapProfileError(err(422, 'VALIDATION_FAILED')).kind).toBe('invalid')
    expect(mapProfileError(err(0, 'NETWORK_ERROR')).kind).toBe('network')
    expect(mapProfileError(err(503, 'STORAGE_UNAVAILABLE')).kind).toBe('server')
    expect(mapProfileError(err(403, 'ADMIN_REQUIRED')).kind).toBe('forbidden')
    expect(mapProfileError(new Error('x')).kind).toBe('unknown')
  })
})

describe('profileSchema', () => {
  it('họ tên bắt buộc, ≤ 100 ký tự, bỏ khoảng trắng hai đầu', () => {
    expect(profileSchema.safeParse({ fullName: '   ' }).error?.issues[0]?.message).toBe('nameRequired')
    expect(profileSchema.safeParse({ fullName: 'x'.repeat(101) }).error?.issues[0]?.message).toBe('nameTooLong')
    expect(profileSchema.parse({ fullName: '  Ha  ' }).fullName).toBe('Ha')
  })
})

describe('loginAccountOf', () => {
  it('username nếu có, không thì email', async () => {
    const { loginAccountOf } = await import('./types')
    expect(loginAccountOf({ username: 'admin.ha', email: 'a@x' })).toBe('admin.ha')
    expect(loginAccountOf({ username: null, email: 'a@x' })).toBe('a@x')
  })
})

describe('canRetryAvatar', () => {
  it('mạng, máy chủ (500 khi tải ảnh lần đầu, API-84) và lỗi không rõ thì cho thử lại; lỗi do ảnh hoặc quyền thì không', () => {
    expect(canRetryAvatar(mapProfileError(err(500, 'INTERNAL_ERROR')))).toBe(true)
    expect(canRetryAvatar(mapProfileError(err(0, 'NETWORK_ERROR')))).toBe(true)
    expect(canRetryAvatar(mapProfileError(new Error('x')))).toBe(true)
    expect(canRetryAvatar(mapProfileError(err(422, 'AVATAR_TOO_LARGE')))).toBe(false)
    expect(canRetryAvatar(mapProfileError(err(422, 'AVATAR_UNSUPPORTED_TYPE')))).toBe(false)
    expect(canRetryAvatar(mapProfileError(err(403, 'ADMIN_REQUIRED')))).toBe(false)
  })
})
