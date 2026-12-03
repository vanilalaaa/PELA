import { normalizeVi } from '@/core/format'
import { SUSPEND_REASON_MAX } from '@/core/ui/lib/suspension'
import type {
  AdminUserDetailDto,
  AdminUserListDto,
  DeleteUserResultDto,
  LearnerReportBlockDto,
  SuspendBodyDto,
  SuspendResultDto,
  UnsuspendBodyDto,
  UnsuspendResultDto,
} from '../pendingContracts'
import data from '@pela/fixtures/mock/learners-admin.json'
import { createMockStore, type MockStore, type StorageLike, type StoredLearner } from './mockLearnersStore'

/**
 * SERVER GIẢ cho Tài khoản người học: một `fetch` mô phỏng `/admin/users` (Bảng 6.13) với mã trạng thái và body lỗi
 * `{"error":{code,message,details}}` để `ApiLearnersRepository` chạy nguyên vẹn, kể cả bộ chuyển DTO → domain.
 * Cả bốn endpoint chưa có trong openapi; `MOCK_PENDING_ENDPOINTS` là chỗ DUY NHẤT liệt kê để gỡ khi backend có (API-41…44).
 */
export const MOCK_PENDING_ENDPOINTS = ['GET /admin/users', 'GET /admin/users/{userId}', 'POST /admin/users/suspend', 'POST /admin/users/unsuspend', 'DELETE /admin/users/{userId}'] as const

export interface MockServerOptions {
  storage?: StorageLike | null
  now?: () => number
  /** Độ trễ mỗi yêu cầu (ms). */
  latencyMs?: number
  store?: MockStore
}

const DAY = 86_400_000
const STATUS_ORDER = { active: 0, suspended: 1, pending_deletion: 2 } as const

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const fail = (status: number, code: string, details: unknown = {}) => reply(status, { error: { code, message: code, details } })
const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve())

/** Một tài khoản như các mock khác (Report) cần thấy: không có độ trễ riêng, đọc và ghi cùng kho với server giả này. */
export interface MockAccountEntry {
  userId: string
  fullName: string
  username: string | null
  avatarUrl: string | null
  status: 'active' | 'suspended' | 'pending_deletion'
  suspendedUntil: string | null
}

export type MockAccountSuspend = 'ok' | 'already_suspended' | 'pending_deletion' | 'not_found'

/** Cầu nối trong tiến trình tới kho Tài khoản (như hai module cùng một cơ sở dữ liệu): một lượt đọc hoặc ghi, không qua `fetch`. */
export interface MockAccounts {
  find(userId: string): MockAccountEntry | null
  suspend(userId: string, spec: { days: number | null; reason: string }): MockAccountSuspend
}

export function createMockLearnersServer(options: MockServerOptions = {}) {
  const now = options.now ?? Date.now
  const store = options.store ?? createMockStore({ storage: options.storage ?? null, now })
  const latency = options.latencyMs ?? 0
  const d = () => store.data
  const grace = data.deletionGraceDays

  /** Admin và id lạ đều là "không tìm thấy" (UC-16 E1). */
  const find = (id: string): StoredLearner | undefined => (d().adminIds.includes(id) ? undefined : d().learners[id])
  const notFound = () => fail(404, 'USER_NOT_FOUND')

  function list(q: URLSearchParams): Response {
    const status = q.get('status')
    if (status && !(status in STATUS_ORDER)) return fail(422, 'VALIDATION_FAILED', [{ field: 'status', code: 'INVALID' }])
    const needle = normalizeVi(q.get('q') ?? '')
    const level = q.get('cefrLevel')
    const from = q.get('registeredFrom') ? Date.parse(q.get('registeredFrom')!) : -Infinity
    const to = q.get('registeredTo') ? Date.parse(q.get('registeredTo')!) : Infinity
    let rows = d().order.flatMap((id) => (d().adminIds.includes(id) ? [] : [d().learners[id]!])).filter((r) => {
      const u = r.dto
      if (needle && !normalizeVi(`${u.fullName} ${u.email}`).includes(needle)) return false
      if (status && u.status !== status) return false
      if (level && u.cefrLevel !== level) return false
      const at = Date.parse(u.createdAt)
      return at >= from && at < to
    })
    const [field = 'createdAt', dir = 'desc'] = (q.get('sort') ?? 'createdAt:desc').split(':')
    const sign = dir === 'asc' ? 1 : -1
    const key = (r: StoredLearner): string | number => {
      switch (field) {
        case 'fullName': return r.dto.fullName
        case 'email': return r.dto.email
        case 'cefrLevel': return r.dto.cefrLevel ?? ''
        case 'lessonsCompleted': return r.dto.lessonsCompleted
        case 'status': return STATUS_ORDER[r.dto.status]
        default: return Date.parse(r.dto.createdAt)
      }
    }
    rows = [...rows].sort((a, b) => {
      const x = key(a)
      const y = key(b)
      return sign * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'vi'))
    })
    const page = Math.max(1, Number(q.get('page') ?? 1))
    const pageSize = Math.min(100, Math.max(1, Number(q.get('pageSize') ?? 20)))
    const body: AdminUserListDto = { items: rows.slice((page - 1) * pageSize, page * pageSize).map((r) => ({ ...r.dto })), total: rows.length, deletionGraceDays: grace }
    return reply(200, body)
  }

  function reportBlock(pick: (r: { reporterId: string; targetId: string }) => boolean): LearnerReportBlockDto {
    const all = d().reports.filter(pick).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    return { total: all.length, items: all.slice(0, 10).map((r) => ({ reportId: r.reportId, reason: r.reason, status: r.status, createdAt: r.createdAt })) }
  }

  function detail(id: string): Response {
    const r = find(id)
    if (!r) return notFound()
    const about = reportBlock((x) => x.targetId === id)
    const body: AdminUserDetailDto = {
      ...r.dto,
      username: r.username,
      nativeLanguage: r.nativeLanguage,
      deletionGraceDays: grace,
      progress: { stars: r.stars, streakDays: r.streakDays, lessonsCompleted: r.dto.lessonsCompleted },
      activity: r.activity.slice(0, 20),
      reportsAbout: { ...about, openCount: d().reports.filter((x) => x.targetId === id && x.status === 'open').length },
      reportsBy: reportBlock((x) => x.reporterId === id),
    }
    return reply(200, body)
  }

  function userIdsOf(body: { userIds?: unknown }): string[] | null {
    return Array.isArray(body.userIds) && body.userIds.length > 0 && body.userIds.every((x) => typeof x === 'string') ? (body.userIds as string[]) : null
  }

  function suspend(body: Partial<SuspendBodyDto>): Response {
    const ids = userIdsOf(body)
    const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
    const details: { field: string; code: string }[] = []
    if (!ids) details.push({ field: 'userIds', code: 'REQUIRED' })
    if (reason === '') details.push({ field: 'reason', code: 'REASON_REQUIRED' })
    else if (reason.length > SUSPEND_REASON_MAX) details.push({ field: 'reason', code: 'REASON_TOO_LONG' })
    if (body.days !== null && (typeof body.days !== 'number' || !Number.isInteger(body.days) || body.days < 1)) details.push({ field: 'days', code: 'INVALID' })
    if (details.length > 0) return fail(422, 'VALIDATION_FAILED', details)

    const until = body.days === null || body.days === undefined ? null : new Date(now() + body.days * DAY).toISOString()
    let suspended = 0
    // Chỉ tài khoản đang hoạt động bị đình chỉ: đang bị đình chỉ hoặc chờ xóa, Admin, id lạ đều bị bỏ qua (không rút ngắn đình chỉ vĩnh viễn).
    for (const id of new Set(ids!)) {
      const r = find(id)
      if (!r || r.dto.status !== 'active') continue
      r.dto.status = 'suspended'
      r.dto.suspendedUntil = until
      r.dto.suspendReason = reason
      suspended += 1
    }
    store.save()
    const out: SuspendResultDto = { suspended, suspendedUntil: until }
    return reply(200, out)
  }

  function unsuspend(body: Partial<UnsuspendBodyDto>): Response {
    const ids = userIdsOf(body)
    if (!ids) return fail(422, 'VALIDATION_FAILED', [{ field: 'userIds', code: 'REQUIRED' }])
    let unsuspended = 0
    for (const id of new Set(ids)) {
      const r = find(id)
      if (!r || r.dto.status !== 'suspended') continue
      r.dto.status = 'active'
      r.dto.suspendedUntil = null
      r.dto.suspendReason = null
      unsuspended += 1
    }
    store.save()
    const out: UnsuspendResultDto = { unsuspended }
    return reply(200, out)
  }

  function remove(id: string): Response {
    const r = find(id)
    if (!r) return notFound()
    if (r.dto.status === 'pending_deletion') return fail(409, 'ACCOUNT_PENDING_DELETION')
    r.dto.status = 'pending_deletion'
    r.dto.suspendedUntil = null
    r.dto.suspendReason = null
    r.dto.deletionScheduledAt = new Date(now() + grace * DAY).toISOString()
    store.save()
    const out: DeleteUserResultDto = { userId: id, deletionScheduledAt: r.dto.deletionScheduledAt }
    return reply(200, out)
  }

  async function route(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname.replace(/^.*\/v1/, '')
    const method = req.method.toUpperCase()
    let m: RegExpMatchArray | null
    if (method === 'GET' && path === '/admin/users') return list(url.searchParams)
    if (method === 'POST' && path === '/admin/users/suspend') return suspend((await req.json().catch(() => ({}))) as Partial<SuspendBodyDto>)
    if (method === 'POST' && path === '/admin/users/unsuspend') return unsuspend((await req.json().catch(() => ({}))) as Partial<UnsuspendBodyDto>)
    if ((m = path.match(/^\/admin\/users\/([^/]+)$/))) {
      if (method === 'GET') return detail(m[1]!)
      if (method === 'DELETE') return remove(m[1]!)
    }
    return fail(404, 'NOT_FOUND')
  }

  return {
    fetch: async (input: Request): Promise<Response> => {
      await sleep(latency)
      return route(input)
    },
    store,
    accounts: {
      find(userId) {
        const r = find(userId)
        return r ? { userId, fullName: r.dto.fullName, username: r.username, avatarUrl: r.dto.avatarUrl, status: r.dto.status, suspendedUntil: r.dto.suspendedUntil } : null
      },
      suspend(userId, spec) {
        const r = find(userId)
        if (!r) return 'not_found'
        if (r.dto.status === 'pending_deletion') return 'pending_deletion'
        if (r.dto.status === 'suspended') return 'already_suspended'
        r.dto.status = 'suspended'
        r.dto.suspendedUntil = spec.days === null ? null : new Date(now() + spec.days * DAY).toISOString()
        r.dto.suspendReason = spec.reason
        store.save()
        return 'ok'
      },
    } satisfies MockAccounts,
    /** Cho test và nút dev: id Admin mà server coi như không tồn tại. */
    adminId: data.admin.userId,
  }
}

export type MockLearnersServer = ReturnType<typeof createMockLearnersServer>
