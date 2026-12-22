import adminAuth from '@pela/fixtures/mock/admin-auth.json'

/**
 * SERVER GIẢ cho xác thực Admin (UC-15): một `fetch` mô phỏng `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`
 * và `GET /admin/me` (đều có trong openapi) để `ApiAuthRepository` và cả middleware thật (Bearer, làm mới phiên, chặn 403,
 * đo lệch giờ từ header `Date`) chạy nguyên vẹn. Mỗi tài khoản của `@pela/fixtures/mock/admin-auth.json` ứng với một ca
 * của UC-15: đúng, sai mật khẩu (E1), người học (E2), tạm khóa (E3), không hoạt động, mất mạng, lỗi máy chủ, quá nhiều yêu
 * cầu và phiên hết hạn. Token giả có dạng `mock-access:<email>:<n>`.
 */
type Account = { case: string; userId?: string; fullName: string; role: string; status: string; avatarUrl: string | null }

export interface MockAuthServerOptions {
  now?: () => number
  /** Độ trễ mỗi yêu cầu (ms) để thấy trạng thái "đang đăng nhập". */
  latencyMs?: number
  accounts?: Record<string, Account>
  password?: string
  lockMinutes?: number
}

const RETRY_AFTER_SECONDS = 30
const reply = (status: number, body: unknown, now: number, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), Date: new Date(now).toUTCString(), ...headers },
  })
const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve())

export function createMockAuthServer(options: MockAuthServerOptions = {}) {
  const now = options.now ?? Date.now
  const accounts = options.accounts ?? (adminAuth.accounts as Record<string, Account>)
  const password = options.password ?? adminAuth.password
  const lockMinutes = options.lockMinutes ?? adminAuth.lockMinutes
  const latency = options.latencyMs ?? 0
  const lockedUntil = new Map<string, number>()
  const answered = new Set<string>()
  let seq = 0

  const fail = (status: number, code: string, details: unknown = {}, headers: Record<string, string> = {}) => reply(status, { error: { code, message: code, details } }, now(), headers)
  const tokens = (email: string) => {
    seq += 1
    return { accessToken: `mock-access:${email}:${seq}`, refreshToken: `mock-refresh:${email}:${seq}`, expiresIn: 3600, tokenType: 'bearer' as const }
  }
  const emailOf = (token: string, kind: 'access' | 'refresh') => {
    const [prefix, email = ''] = token.split(':')
    return prefix === `mock-${kind}` && accounts[email] ? email : null
  }

  async function login(req: Request): Promise<Response> {
    const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string }
    const key = (body.email ?? '').trim().toLowerCase()
    const account = accounts[key]
    if (!account) return fail(401, 'INVALID_CREDENTIALS')
    switch (account.case) {
      case 'offline':
        throw new TypeError('Failed to fetch')
      case 'server':
        return fail(503, 'AUTH_PROVIDER_UNAVAILABLE')
      case 'rateLimited':
        return fail(429, 'TOO_MANY_REQUESTS', {}, { 'Retry-After': String(RETRY_AFTER_SECONDS) })
      case 'wrongPassword':
        return fail(401, 'INVALID_CREDENTIALS')
      case 'locked': {
        const current = lockedUntil.get(key)
        const until = current && current > now() ? current : now() + lockMinutes * 60_000
        lockedUntil.set(key, until)
        return fail(423, 'ACCOUNT_LOCKED', { lockedUntil: new Date(until).toISOString() })
      }
      default:
    }
    if (body.password !== password) return fail(401, 'INVALID_CREDENTIALS')
    if (account.case === 'inactive') return fail(403, 'ACCOUNT_SUSPENDED', { reason: 'mock', suspendedUntil: null })
    return reply(200, tokens(key), now())
  }

  function refresh(body: { refreshToken?: string }): Response {
    const email = emailOf(body.refreshToken ?? '', 'refresh')
    if (!email || accounts[email]!.case === 'expired') return fail(401, 'INVALID_REFRESH_TOKEN')
    return reply(200, tokens(email), now())
  }

  function me(req: Request): Response {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const email = emailOf(token, 'access')
    if (!email) return fail(401, 'UNAUTHORIZED')
    const account = accounts[email]!
    // Phiên hết hạn: lần đầu sau đăng nhập còn hợp lệ, các lần sau (tải lại trang) bị từ chối; làm mới cũng bị từ chối.
    if (account.case === 'expired') {
      if (answered.has(token)) return fail(401, 'UNAUTHORIZED')
      answered.add(token)
    }
    if (account.role !== 'admin' || account.status !== 'active') return fail(403, 'ADMIN_REQUIRED')
    return reply(200, { userId: account.userId ?? `mock-${email}`, email, fullName: account.fullName, avatarUrl: account.avatarUrl, role: 'admin', status: 'active', timezone: 'Asia/Ho_Chi_Minh' }, now())
  }

  return {
    fetch: async (input: Request): Promise<Response> => {
      await sleep(latency)
      const path = new URL(input.url).pathname.replace(/^.*\/v1/, '')
      const method = input.method.toUpperCase()
      if (method === 'POST' && path === '/auth/login') return login(input)
      if (method === 'POST' && path === '/auth/refresh') return refresh((await input.json().catch(() => ({}))) as { refreshToken?: string })
      if (method === 'POST' && path === '/auth/logout') return reply(204, undefined, now())
      if (method === 'GET' && path === '/admin/me') return me(input)
      return fail(404, 'NOT_FOUND')
    },
  }
}

/** Đường dẫn do server giả xác thực phụ trách (phần còn lại thuộc server giả Danh bạ/Hồ sơ/Nhật ký). */
export const isAuthPath = (method: string, path: string) => path.startsWith('/auth/') || (method.toUpperCase() === 'GET' && path === '/admin/me')

export type MockAuthServer = ReturnType<typeof createMockAuthServer>
