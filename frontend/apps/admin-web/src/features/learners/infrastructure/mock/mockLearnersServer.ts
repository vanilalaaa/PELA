import { normalizeVi, todayVn } from '@/core/format'
import { SUSPEND_REASON_MAX } from '@/core/ui/lib/suspension'
import data from '@pela/fixtures/mock/learners-admin.json'
import type { AccountStatusChangeDto, AdminLearnerRowDto, AdminUserDetailDto, AdminUserListDto, AdminUserReportDto, AdminUserRowDto, SuspendBodyDto, SuspendResultDto, UnsuspendBodyDto, UnsuspendResultDto } from '../pendingContracts'
import { createMockStore, type MockStore, type StorageLike, type StoredLearner, type StoredReport } from './mockLearnersStore'

/**
 * SERVER GIẢ cho Tài khoản người học: một `fetch` mô phỏng `/admin/users` theo openapi (PR #45) với mã trạng thái và body lỗi
 * `{"error":{code,message,details}}` để `ApiLearnersRepository` chạy nguyên vẹn, kể cả bộ chuyển DTO → domain.
 * Chỗ khác server thật: trả thêm `deletionGraceDays` (API-73) và `activity[].title` (API-76), liệt kê ở `MOCK_PENDING_FIELDS`.
 */
export const MOCK_PENDING_FIELDS = ['GET /admin/users, /admin/users/{userId}: deletionGraceDays (API-73)', 'GET /admin/users/{userId}: activity[].title (API-76)'] as const

export interface MockServerOptions {
  storage?: StorageLike | null
  now?: () => number
  /** Độ trễ mỗi yêu cầu (ms). */
  latencyMs?: number
  store?: MockStore
  /** `empty` (danh sách rỗng), `error` (500), `forbidden` (403 `ADMIN_REQUIRED`): thử trạng thái của trang (`?mockScenario=`). */
  scenario?: string | null
}

const DAY = 86_400_000
const STATUS_ORDER = { active: 0, suspended: 1, pending_deletion: 2 } as const
/** Trường `sort` server nhận ở `GET /admin/users` (mô tả openapi listLearners). */
const USER_SORT_FIELDS: readonly string[] = ['fullName', 'email', 'createdAt', 'cefrLevel', 'status']
const SORT_PATTERN = /^[A-Za-z]+:(asc|desc)$/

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

  /** Admin và id lạ đều là "không tìm thấy" khi xem (UC-16 E1, C9); thao tác trên Admin trả 403 `TARGET_IS_ADMIN`. */
  const find = (id: string): StoredLearner | undefined => (d().adminIds.includes(id) ? undefined : d().learners[id])
  const isAdmin = (id: string) => d().adminIds.includes(id)
  const notFound = () => fail(404, 'USER_NOT_FOUND')

  const userRow = (r: StoredLearner): AdminUserRowDto => ({
    userId: r.dto.userId,
    fullName: r.dto.fullName,
    email: r.dto.email,
    username: r.username,
    avatarUrl: r.dto.avatarUrl,
    role: 'learner',
    status: r.dto.status,
    cefrLevel: r.dto.cefrLevel,
    createdAt: r.dto.createdAt,
    suspendedUntil: r.dto.suspendedUntil,
    suspendReason: r.dto.suspendReason,
    deletionRequestedAt: r.dto.deletionScheduledAt ? new Date(Date.parse(r.dto.deletionScheduledAt) - grace * DAY).toISOString() : null,
    deletionScheduledAt: r.dto.deletionScheduledAt,
  })
  const learnerRow = (r: StoredLearner): AdminLearnerRowDto => ({ user: userRow(r), lessonsCompleted: r.dto.lessonsCompleted })
  const party = (id: string) => {
    const r = d().learners[id]
    return r ? { userId: id, fullName: r.dto.fullName, username: r.username, avatarUrl: r.dto.avatarUrl, status: r.dto.status } : { userId: id, fullName: null, username: null, avatarUrl: null, status: 'deleted' }
  }
  const openAbout = (id: string) => d().reports.filter((x) => x.targetId === id && x.status === 'open').length
  const reportDto = (x: StoredReport): AdminUserReportDto => ({
    reportId: x.reportId,
    reporter: party(x.reporterId),
    reported: party(x.targetId),
    reason: x.reason,
    note: null,
    status: x.status,
    action: null,
    banDays: null,
    openReportsAboutReported: openAbout(x.targetId),
    resolvedBy: null,
    resolvedAt: null,
    createdAt: x.createdAt,
  })

  const DATE = /^\d{4}-\d{2}-\d{2}$/

  function list(q: URLSearchParams): Response {
    const status = q.get('status')
    if (status && !(status in STATUS_ORDER)) return fail(422, 'VALIDATION_FAILED', [{ field: 'status', code: 'INVALID' }])
    const from = q.get('from')
    const to = q.get('to')
    if ((from && !DATE.test(from)) || (to && !DATE.test(to))) return fail(422, 'VALIDATION_FAILED', [{ field: from && !DATE.test(from) ? 'from' : 'to', code: 'INVALID' }])
    if (from && to && from > to) return fail(422, 'VALIDATION_FAILED', [{ field: 'from', code: 'FROM_AFTER_TO' }])
    const needle = normalizeVi(q.get('q') ?? '')
    const level = q.get('cefrLevel')
    const all = options.scenario === 'empty' ? [] : d().order.flatMap((id) => (d().adminIds.includes(id) ? [] : [d().learners[id]!]))
    let rows = all.filter((r) => {
      const u = r.dto
      if (needle && !normalizeVi(`${u.fullName} ${u.email}`).includes(needle)) return false
      if (status && u.status !== status) return false
      if (level && u.cefrLevel !== level) return false
      // C15: from/to là ngày theo giờ Việt Nam, tính cả hai đầu.
      const day = todayVn(Date.parse(u.createdAt))
      return (!from || day >= from) && (!to || day <= to)
    })
    const rawSort = q.get('sort') ?? 'createdAt:desc'
    // openapi listLearners: pattern `field:asc|desc`, trường ∈ USER_SORT_FIELDS, trường khác → 422. Danh sách riêng của server giả
    // (không dùng hằng của app) để test bắt được khi app gửi trường server không nhận.
    if (!SORT_PATTERN.test(rawSort) || !USER_SORT_FIELDS.includes(rawSort.split(':')[0]!)) return fail(422, 'VALIDATION_FAILED', [{ field: 'sort', code: 'INVALID' }])
    const [field, dir] = rawSort.split(':')
    const sign = dir === 'asc' ? 1 : -1
    const key = (r: StoredLearner): string | number => {
      switch (field) {
        case 'fullName': return r.dto.fullName
        case 'email': return r.dto.email
        case 'cefrLevel': return r.dto.cefrLevel ?? ''
        case 'status': return STATUS_ORDER[r.dto.status]
        default: return Date.parse(r.dto.createdAt)
      }
    }
    rows = [...rows].sort((a, b) => {
      const x = key(a)
      const y = key(b)
      return sign * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'vi'))
    })
    const page = Number(q.get('page') ?? 1)
    const limit = Number(q.get('limit') ?? 20)
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) return fail(422, 'VALIDATION_FAILED', [{ field: 'limit', code: 'INVALID' }])
    const body: AdminUserListDto = {
      items: rows.slice((page - 1) * limit, page * limit).map(learnerRow),
      page,
      limit,
      total: rows.length,
      ...(q.get('include') === 'counts'
        ? { counts: { active: all.filter((r) => r.dto.status === 'active').length, suspended: all.filter((r) => r.dto.status === 'suspended').length, pending_deletion: all.filter((r) => r.dto.status === 'pending_deletion').length } }
        : {}),
      // PENDING API-73
      deletionGraceDays: grace,
    }
    return reply(200, body)
  }

  function reportBlock(pick: (r: StoredReport) => boolean) {
    const all = d().reports.filter(pick).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    return { total: all.length, items: all.slice(0, 10).map(reportDto) }
  }

  function detail(id: string): Response {
    const r = find(id)
    if (!r) return notFound()
    const body: AdminUserDetailDto = {
      user: userRow(r),
      starTotal: r.stars,
      allTimeRank: r.stars > 0 ? 1 + Object.values(d().learners).filter((x) => x.stars > r.stars).length : null,
      currentStreak: r.streakDays,
      lessonsCompleted: r.dto.lessonsCompleted,
      wordsLearned: r.dto.lessonsCompleted * 8,
      finalTestsPassed: Math.floor(r.dto.lessonsCompleted / 6),
      activity: r.activity.slice(0, 20),
      reportsAbout: { ...reportBlock((x) => x.targetId === id), openCount: openAbout(id) },
      reportsBy: reportBlock((x) => x.reporterId === id),
      // PENDING API-73
      deletionGraceDays: grace,
    }
    return reply(200, body)
  }

  const change = (r: StoredLearner, before: string): AccountStatusChangeDto => ({
    userId: r.dto.userId,
    before,
    after: r.dto.status,
    suspendedUntil: r.dto.suspendedUntil,
    reason: r.dto.suspendReason,
    deletionScheduledAt: r.dto.deletionScheduledAt,
    authSync: 'done',
  })

  function userIdsOf(body: { userIds?: unknown }): string[] | null {
    return Array.isArray(body.userIds) && body.userIds.length > 0 && body.userIds.every((x) => typeof x === 'string') ? (body.userIds as string[]) : null
  }

  function suspend(body: Partial<SuspendBodyDto>): Response {
    const ids = userIdsOf(body)
    const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
    const permanent = body.permanent === true
    const details: { field: string; code: string }[] = []
    if (!ids) details.push({ field: 'userIds', code: 'REQUIRED' })
    if (reason === '') details.push({ field: 'reason', code: 'REASON_REQUIRED' })
    else if (reason.length > SUSPEND_REASON_MAX) details.push({ field: 'reason', code: 'REASON_TOO_LONG' })
    if (!permanent && (typeof body.days !== 'number' || !Number.isInteger(body.days) || body.days < 1)) details.push({ field: 'days', code: 'INVALID' })
    if (details.length > 0) return fail(422, 'VALIDATION_FAILED', details)

    const unique = [...new Set(ids!)]
    const until = permanent ? null : new Date(now() + body.days! * DAY).toISOString()
    // Một id: lỗi rõ ràng (403/404/409). Nhiều id: xử lý từng id, id không hợp lệ vào `skipped` (C10).
    if (unique.length === 1) {
      const id = unique[0]!
      if (isAdmin(id)) return fail(403, 'TARGET_IS_ADMIN')
      const r = find(id)
      if (!r) return notFound()
      if (r.dto.status === 'pending_deletion') return fail(409, 'ACCOUNT_PENDING_DELETION', { deletionScheduledAt: r.dto.deletionScheduledAt })
      if (r.dto.status === 'suspended') return fail(409, 'ACCOUNT_ALREADY_SUSPENDED', { suspendedUntil: r.dto.suspendedUntil })
    }
    const out: SuspendResultDto = { succeeded: [], skipped: [] }
    for (const id of unique) {
      if (isAdmin(id)) { out.skipped.push({ userId: id, reason: 'target_is_admin' }); continue }
      const r = find(id)
      if (!r) { out.skipped.push({ userId: id, reason: 'not_found' }); continue }
      if (r.dto.status === 'pending_deletion') { out.skipped.push({ userId: id, reason: 'pending_deletion' }); continue }
      // Không rút ngắn hay đổi hạn đình chỉ đang có (C16).
      if (r.dto.status === 'suspended') { out.skipped.push({ userId: id, reason: 'already_suspended' }); continue }
      r.dto.status = 'suspended'
      r.dto.suspendedUntil = until
      r.dto.suspendReason = reason
      out.succeeded.push(change(r, 'active'))
    }
    store.save()
    return reply(200, out)
  }

  function unsuspend(body: Partial<UnsuspendBodyDto>): Response {
    const ids = userIdsOf(body)
    if (!ids) return fail(422, 'VALIDATION_FAILED', [{ field: 'userIds', code: 'REQUIRED' }])
    const unique = [...new Set(ids)]
    if (unique.length === 1) {
      const id = unique[0]!
      if (isAdmin(id)) return fail(403, 'TARGET_IS_ADMIN')
      const r = find(id)
      if (!r) return notFound()
      if (r.dto.status !== 'suspended') return fail(409, 'NOT_SUSPENDED')
    }
    const out: UnsuspendResultDto = { succeeded: [], skipped: [] }
    for (const id of unique) {
      if (isAdmin(id)) { out.skipped.push({ userId: id, reason: 'target_is_admin' }); continue }
      const r = find(id)
      if (!r) { out.skipped.push({ userId: id, reason: 'not_found' }); continue }
      if (r.dto.status !== 'suspended') { out.skipped.push({ userId: id, reason: 'not_suspended' }); continue }
      r.dto.status = 'active'
      r.dto.suspendedUntil = null
      r.dto.suspendReason = null
      out.succeeded.push(change(r, 'suspended'))
    }
    store.save()
    return reply(200, out)
  }

  function remove(id: string): Response {
    if (isAdmin(id)) return fail(403, 'TARGET_IS_ADMIN')
    const r = find(id)
    if (!r) return notFound()
    if (r.dto.status === 'pending_deletion') return fail(409, 'ACCOUNT_PENDING_DELETION', { deletionScheduledAt: r.dto.deletionScheduledAt })
    const before = r.dto.status
    r.dto.status = 'pending_deletion'
    r.dto.suspendedUntil = null
    r.dto.suspendReason = null
    r.dto.deletionScheduledAt = new Date(now() + grace * DAY).toISOString()
    store.save()
    return reply(200, change(r, before))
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
      if (options.scenario === 'forbidden') return fail(403, 'ADMIN_REQUIRED')
      if (options.scenario === 'error') return fail(500, 'INTERNAL_ERROR')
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
