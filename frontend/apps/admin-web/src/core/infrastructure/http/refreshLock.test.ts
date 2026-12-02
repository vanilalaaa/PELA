import {
  ApiRequestError,
  createAuthMiddleware,
  createMemoryTokenStore,
  createRefreshCoordinator,
  type RefreshCoordinator,
  type SessionTokens,
  type TokenStore,
} from '@pela/api-contract'
import { describe, expect, it, vi } from 'vitest'
import { createLocalStorageTokenStore } from '../storage/localStorageTokenStore'
import { createMemoryLocks, withRefreshLock } from './refreshLock'

const OLD: SessionTokens = { accessToken: 'A0', refreshToken: 'R0' }
const NEW: SessionTokens = { accessToken: 'A1', refreshToken: 'R1' }

function sharedStorage() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

describe('withRefreshLock', () => {
  it('không có Web Locks thì giữ nguyên hành vi (gọi thẳng)', async () => {
    const request = vi.fn(async () => NEW)
    const wrapped = withRefreshLock(request, createMemoryTokenStore(OLD), null)
    await expect(wrapped('R0')).resolves.toEqual(NEW)
    expect(request).toHaveBeenCalledWith('R0')
  })
  it('refresh token trong storage đã khác → dùng token mới, không gọi /auth/refresh', async () => {
    const request = vi.fn(async () => NEW)
    const wrapped = withRefreshLock(request, createMemoryTokenStore(NEW), createMemoryLocks())
    await expect(wrapped('R0')).resolves.toEqual(NEW)
    expect(request).not.toHaveBeenCalled()
  })
  it('token vẫn như cũ → gọi /auth/refresh', async () => {
    const request = vi.fn(async () => NEW)
    const wrapped = withRefreshLock(request, createMemoryTokenStore(OLD), createMemoryLocks())
    await expect(wrapped('R0')).resolves.toEqual(NEW)
    expect(request).toHaveBeenCalledOnce()
  })
  it('phiên đã bị xóa ở tab khác trong lúc chờ khóa → 401 SESSION_CLEARED, không gọi API', async () => {
    const request = vi.fn(async () => NEW)
    const wrapped = withRefreshLock(request, createMemoryTokenStore(null), createMemoryLocks())
    await expect(wrapped('R0')).rejects.toMatchObject({ status: 401, code: 'SESSION_CLEARED' })
    expect(request).not.toHaveBeenCalled()
  })
})

/** Dựng "một tab": token store đọc chung storage, coordinator riêng, middleware riêng (như hai cửa sổ thật). */
function tab(storage: ReturnType<typeof sharedStorage>, locks: ReturnType<typeof createMemoryLocks>, backend: { refresh: (rt: string) => Promise<SessionTokens> }, onExpired = vi.fn()) {
  const tokenStore: TokenStore = createLocalStorageTokenStore(storage)
  const coordinator: RefreshCoordinator = createRefreshCoordinator({
    tokenStore,
    requestRefresh: withRefreshLock((rt) => backend.refresh(rt), tokenStore, locks),
    onSessionExpired: onExpired,
  })
  const fetchFn = vi.fn(async (req: Request) =>
    // Server chỉ nhận access token mới (A1); token cũ A0 đã hết hạn.
    new Response(null, { status: req.headers.get('Authorization') === 'Bearer A1' ? 200 : 401 }),
  ) as unknown as typeof fetch
  const middleware = createAuthMiddleware({ tokenStore, coordinator, fetchFn })
  /** Một request đi hết vòng: gắn token → server 401 → làm mới → gọi lại. */
  const call = async (id: string) => {
    const request = new Request('http://api.test/v1/admin/x', { method: 'POST', body: '{}' })
    const ctx = { request, schemaPath: '/admin/x', id } as never
    const sent = (await (middleware.onRequest as (c: never) => Promise<Request>)(ctx)) ?? request
    const first = new Response(null, { status: sent.headers.get('Authorization') === 'Bearer A1' ? 200 : 401 })
    const retried = await (middleware.onResponse as (c: never) => Promise<Response | undefined>)({ request: sent, response: first, schemaPath: '/admin/x', id } as never)
    return retried ?? first
  }
  return { tokenStore, call, onExpired }
}

describe('hai tab cùng nhận 401', () => {
  it('chỉ một lần gọi /auth/refresh; cả hai gọi lại thành công', async () => {
    const storage = sharedStorage()
    await createLocalStorageTokenStore(storage).set(OLD)
    const locks = createMemoryLocks()
    // Backend giả: refresh token xoay vòng, dùng lại token cũ thì bị từ chối (như Supabase).
    let current = 'R0'
    const refresh = vi.fn(async (rt: string): Promise<SessionTokens> => {
      await new Promise((r) => setTimeout(r, 5))
      if (rt !== current) throw new ApiRequestError(401, 'INVALID_REFRESH_TOKEN', 'reused')
      current = 'R1'
      return NEW
    })
    const a = tab(storage, locks, { refresh })
    const b = tab(storage, locks, { refresh })
    const [ra, rb] = await Promise.all([a.call('a'), b.call('b')])
    expect([ra.status, rb.status]).toEqual([200, 200])
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(a.onExpired).not.toHaveBeenCalled()
    expect(b.onExpired).not.toHaveBeenCalled()
    expect(await a.tokenStore.get()).toEqual(NEW)
    expect(await b.tokenStore.get()).toEqual(NEW)
  })

  it('không có khóa thì tab chậm dùng lại refresh token cũ và bị từ chối (chứng minh vì sao cần khóa)', async () => {
    const storage = sharedStorage()
    await createLocalStorageTokenStore(storage).set(OLD)
    let current = 'R0'
    const refresh = vi.fn(async (rt: string): Promise<SessionTokens> => {
      await new Promise((r) => setTimeout(r, 5))
      if (rt !== current) throw new ApiRequestError(401, 'INVALID_REFRESH_TOKEN', 'reused')
      current = 'R1'
      return NEW
    })
    const mkTab = () => {
      const tokenStore = createLocalStorageTokenStore(storage)
      const coordinator = createRefreshCoordinator({ tokenStore, requestRefresh: refresh, onSessionExpired: vi.fn() })
      return coordinator
    }
    const [r1, r2] = await Promise.all([mkTab().refresh(), mkTab().refresh()])
    expect(refresh).toHaveBeenCalledTimes(2)
    expect([r1 === null, r2 === null].filter(Boolean)).toHaveLength(1)
  })
})
