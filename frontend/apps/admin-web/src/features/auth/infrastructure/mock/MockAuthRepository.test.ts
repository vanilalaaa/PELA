import { ApiRequestError, createMemoryTokenStore } from '@pela/api-contract'
import { describe, expect, it } from 'vitest'
import { createMockAuthRepository } from './MockAuthRepository'
import adminAuth from '@pela/fixtures/mock/admin-auth.json'

const PW = adminAuth.password
const NOW = Date.parse('2026-12-01T00:00:00Z')

function setup(now = () => NOW) {
  const tokenStore = createMemoryTokenStore()
  return { tokenStore, repo: createMockAuthRepository({ tokenStore, now }) }
}
const lockedUntilOf = (e: ApiRequestError | null) => ((e as ApiRequestError).details as { lockedUntil: string }).lockedUntil
const reason = async (p: Promise<unknown>) => {
  try {
    await p
    return null
  } catch (e) {
    return e as ApiRequestError
  }
}

describe('MockAuthRepository.login', () => {
  it('đúng: trả token, getMe trả Admin đang hoạt động', async () => {
    const { repo, tokenStore } = setup()
    await tokenStore.set(await repo.login('admin@pela.vn', PW))
    const me = await repo.getMe()
    expect([me.role, me.status, me.fullName]).toEqual(['admin', 'active', 'Trần Thu Hà'])
  })
  it('E1: sai mật khẩu, tài khoản lạ, tài khoản wrongpass → 401 INVALID_CREDENTIALS', async () => {
    const { repo } = setup()
    for (const [email, pw] of [['admin@pela.vn', 'sai'], ['khong@co.vn', PW], ['wrongpass@pela.vn', PW]] as const) {
      const e = await reason(repo.login(email, pw))
      expect([e?.status, e?.code]).toEqual([401, 'INVALID_CREDENTIALS'])
    }
  })
  it('E2: người học đăng nhập được nhưng getMe trả 403 ADMIN_REQUIRED', async () => {
    const { repo, tokenStore } = setup()
    await tokenStore.set(await repo.login('learner@pela.vn', PW))
    const e = await reason(repo.getMe())
    expect([e?.status, e?.code]).toEqual([403, 'ADMIN_REQUIRED'])
  })
  it('E3: tạm khóa 15 phút, lockedUntil giữ nguyên giữa các lần thử, tính lại khi hết hạn', async () => {
    let t = NOW
    const { repo } = setup(() => t)
    const first = await reason(repo.login('locked@pela.vn', PW))
    expect([first?.status, first?.code]).toEqual([423, 'ACCOUNT_LOCKED'])
    const until = lockedUntilOf(first)
    expect(Date.parse(until)).toBe(NOW + 15 * 60_000)
    t = NOW + 5 * 60_000
    expect(lockedUntilOf(await reason(repo.login('locked@pela.vn', PW)))).toBe(until)
    t = NOW + 16 * 60_000
    expect(Date.parse(lockedUntilOf(await reason(repo.login('locked@pela.vn', PW))))).toBe(t + 15 * 60_000)
  })
  it('không hoạt động, mất mạng, lỗi máy chủ, quá nhiều yêu cầu', async () => {
    const { repo } = setup()
    const code = async (email: string) => {
      const e = await reason(repo.login(email, PW))
      return [e?.status, e?.code]
    }
    expect(await code('inactive@pela.vn')).toEqual([403, 'ACCOUNT_SUSPENDED'])
    expect(await code('offline@pela.vn')).toEqual([0, 'NETWORK_ERROR'])
    expect(await code('server@pela.vn')).toEqual([503, 'AUTH_PROVIDER_UNAVAILABLE'])
    expect(await code('ratelimit@pela.vn')).toEqual([429, 'TOO_MANY_REQUESTS'])
  })
  it('phiên hết hạn: getMe lần đầu hợp lệ, lần sau 401', async () => {
    const { repo, tokenStore } = setup()
    await tokenStore.set(await repo.login('expired@pela.vn', PW))
    await expect(repo.getMe()).resolves.toMatchObject({ role: 'admin' })
    const e = await reason(repo.getMe())
    expect(e?.status).toBe(401)
  })
  it('không có token → getMe 401', async () => {
    const { repo } = setup()
    expect((await reason(repo.getMe()))?.status).toBe(401)
  })
})
