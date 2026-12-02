import { ApiRequestError, createMemoryTokenStore } from '@pela/api-contract'
import { describe, expect, it, vi } from 'vitest'
import { createAuthUseCases } from './authUseCases'
import { NotAdminError, type AdminMe, type AuthRepository } from './types'

const ADMIN: AdminMe = { userId: '1', email: 'a@pela.vn', fullName: 'A', avatarUrl: null, role: 'admin', status: 'active' }
const TOKENS = { accessToken: 'a', refreshToken: 'r' }

function setup(over: Partial<AuthRepository> = {}) {
  const repo: AuthRepository = {
    login: vi.fn(async () => TOKENS),
    getMe: vi.fn(async () => ADMIN),
    logout: vi.fn(async () => undefined),
    ...over,
  }
  const store = createMemoryTokenStore()
  return { repo, store, uc: createAuthUseCases(repo, store) }
}

describe('login', () => {
  it('thành công: lưu token và trả hồ sơ Admin', async () => {
    const { uc, store } = setup()
    await expect(uc.login('a@pela.vn', 'x')).resolves.toEqual(ADMIN)
    expect(await store.get()).toEqual(TOKENS)
  })
  it('sai thông tin: không lưu token', async () => {
    const { uc, store } = setup({ login: vi.fn(async () => Promise.reject(new ApiRequestError(401, 'INVALID_CREDENTIALS', 'x'))) })
    await expect(uc.login('a', 'b')).rejects.toBeInstanceOf(ApiRequestError)
    expect(await store.get()).toBeNull()
  })
  it('E2: /admin/me 403 ADMIN_REQUIRED → xóa token ngay', async () => {
    const { uc, store } = setup({ getMe: vi.fn(async () => Promise.reject(new ApiRequestError(403, 'ADMIN_REQUIRED', 'x'))) })
    await expect(uc.login('a', 'b')).rejects.toMatchObject({ code: 'ADMIN_REQUIRED' })
    expect(await store.get()).toBeNull()
  })
  it('hồ sơ không phải Admin hoặc không active → NotAdminError và xóa token', async () => {
    for (const me of [{ ...ADMIN, role: 'learner' as const }, { ...ADMIN, status: 'suspended' as const }]) {
      const { uc, store } = setup({ getMe: vi.fn(async () => me) })
      await expect(uc.login('a', 'b')).rejects.toBeInstanceOf(NotAdminError)
      expect(await store.get()).toBeNull()
    }
  })
  it('lỗi mạng ở bước /admin/me cũng không để lại phiên nửa vời', async () => {
    const { uc, store } = setup({ getMe: vi.fn(async () => Promise.reject(new ApiRequestError(0, 'NETWORK_ERROR', 'x'))) })
    await expect(uc.login('a', 'b')).rejects.toBeInstanceOf(ApiRequestError)
    expect(await store.get()).toBeNull()
  })
})

describe('loadSession', () => {
  it('không có token → null, không gọi API', async () => {
    const { uc, repo } = setup()
    await expect(uc.loadSession()).resolves.toBeNull()
    expect(repo.getMe).not.toHaveBeenCalled()
  })
  it('có token → hồ sơ Admin', async () => {
    const { uc, store } = setup()
    await store.set(TOKENS)
    await expect(uc.loadSession()).resolves.toEqual(ADMIN)
  })
  it('không phải Admin → xóa token; lỗi mạng/5xx thì giữ token để thử lại', async () => {
    const a = setup({ getMe: vi.fn(async () => Promise.reject(new ApiRequestError(403, 'ADMIN_REQUIRED', 'x'))) })
    await a.store.set(TOKENS)
    await expect(a.uc.loadSession()).rejects.toBeTruthy()
    expect(await a.store.get()).toBeNull()
    const b = setup({ getMe: vi.fn(async () => Promise.reject(new ApiRequestError(503, 'X', 'x'))) })
    await b.store.set(TOKENS)
    await expect(b.uc.loadSession()).rejects.toBeTruthy()
    expect(await b.store.get()).toEqual(TOKENS)
  })
})

describe('logout', () => {
  it('gọi /auth/logout rồi xóa token', async () => {
    const { uc, store, repo } = setup()
    await store.set(TOKENS)
    await uc.logout()
    expect(repo.logout).toHaveBeenCalledOnce()
    expect(await store.get()).toBeNull()
  })
  it('dù API lỗi vẫn xóa token', async () => {
    const { uc, store } = setup({ logout: vi.fn(async () => Promise.reject(new ApiRequestError(0, 'NETWORK_ERROR', 'x'))) })
    await store.set(TOKENS)
    await expect(uc.logout()).resolves.toBeUndefined()
    expect(await store.get()).toBeNull()
  })
  it('không có phiên thì không gọi API', async () => {
    const { uc, repo } = setup()
    await uc.logout()
    expect(repo.logout).not.toHaveBeenCalled()
  })
})
