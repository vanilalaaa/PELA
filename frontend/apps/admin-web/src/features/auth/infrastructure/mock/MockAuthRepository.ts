import { ApiRequestError, type TokenStore } from '@pela/api-contract'
import adminAuth from '@pela/fixtures/mock/admin-auth.json'
import type { AdminMe, AuthRepository } from '../../application/types'

type Account = { case: string; userId?: string; fullName: string; role: string; status: string; avatarUrl: string | null }

export interface MockAuthDeps {
  /** Nơi lưu token; getMe đọc token ở đây để biết đang là tài khoản nào. */
  tokenStore: TokenStore
  now?: () => number
  /** Độ trễ giả lập (ms) để thấy trạng thái "đang đăng nhập". */
  delayMs?: number
  accounts?: Record<string, Account>
  password?: string
  lockMinutes?: number
}

const wait = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve())

/**
 * Mock xác thực Admin (chỉ nạp khi chạy mock). Mỗi tài khoản trong `@pela/fixtures/mock/admin-auth.json` ứng với một
 * ca của UC-15: đăng nhập đúng, sai mật khẩu (E1), người học (E2), tạm khóa (E3), không hoạt động, mất mạng, lỗi máy chủ,
 * quá nhiều yêu cầu và phiên hết hạn.
 */
export function createMockAuthRepository(deps: MockAuthDeps): AuthRepository {
  const { tokenStore, now = Date.now, delayMs = 0 } = deps
  const accounts = deps.accounts ?? (adminAuth.accounts as Record<string, Account>)
  const password = deps.password ?? adminAuth.password
  const lockMinutes = deps.lockMinutes ?? adminAuth.lockMinutes
  const lockedUntil = new Map<string, number>()
  const answered = new Set<string>()
  let seq = 0

  const fail = (status: number, code: string, details?: unknown) => new ApiRequestError(status, code, `mock ${code}`, details)

  return {
    async login(email, pw) {
      await wait(delayMs)
      const key = email.trim().toLowerCase()
      const account = accounts[key]
      if (!account) throw fail(401, 'INVALID_CREDENTIALS')
      switch (account.case) {
        case 'offline':
          throw new ApiRequestError(0, 'NETWORK_ERROR', 'mock network error')
        case 'server':
          throw fail(503, 'AUTH_PROVIDER_UNAVAILABLE')
        case 'rateLimited':
          throw fail(429, 'TOO_MANY_REQUESTS')
        case 'wrongPassword':
          throw fail(401, 'INVALID_CREDENTIALS')
        case 'locked': {
          const current = lockedUntil.get(key)
          const until = current && current > now() ? current : now() + lockMinutes * 60_000
          lockedUntil.set(key, until)
          throw fail(423, 'ACCOUNT_LOCKED', { lockedUntil: new Date(until).toISOString() })
        }
        default:
      }
      if (pw !== password) throw fail(401, 'INVALID_CREDENTIALS')
      if (account.case === 'inactive') throw fail(403, 'ACCOUNT_SUSPENDED', { reason: 'mock', suspendedUntil: null })
      seq += 1
      return { accessToken: `mock-access:${key}:${seq}`, refreshToken: `mock-refresh:${key}:${seq}` }
    },

    async getMe(): Promise<AdminMe> {
      await wait(delayMs)
      const tokens = await tokenStore.get()
      if (!tokens) throw fail(401, 'UNAUTHORIZED')
      const [, email = ''] = tokens.accessToken.split(':')
      const account = accounts[email]
      if (!account) throw fail(401, 'UNAUTHORIZED')
      // Phiên hết hạn: lần đầu sau đăng nhập còn hợp lệ, các lần sau (tải lại trang) bị từ chối như refresh thất bại.
      if (account.case === 'expired') {
        if (answered.has(tokens.accessToken)) throw fail(401, 'INVALID_REFRESH_TOKEN')
        answered.add(tokens.accessToken)
      }
      if (account.role !== 'admin' || account.status !== 'active') throw fail(403, 'ADMIN_REQUIRED')
      return {
        // Admin chính dùng id của dev seed để khớp server giả Danh bạ/Hồ sơ/Nhật ký.
        userId: account.userId ?? `mock-${email}`,
        email,
        fullName: account.fullName,
        avatarUrl: account.avatarUrl,
        role: 'admin',
        status: 'active',
      }
    },

    async logout() {
      await wait(delayMs)
    },
  }
}
