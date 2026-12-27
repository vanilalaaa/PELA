import { todayVn } from '@/core/format'
import type { UserReportSortParam } from '../../application/types'
import { SUSPEND_REASON_MAX } from '@/core/ui/lib/suspension'
import type { AccountDirectory, DirectoryEntry } from './accountDirectory'
import { createFixtureDirectory, createMockStore, type MockStore, type StorageLike, type StoredAppReport, type StoredUserReport } from './mockReportsStore'
import type { AppReportDto, AppReportListDto, BanBodyDto, BanResultDto, IgnoreBatchBodyDto, IgnoreBatchResultDto, LearnerDetailDto, ReportPartyDto, ResolveBodyDto, UserReportDto, UserReportListDto } from '../reportsDtos'

/**
 * SERVER GIẢ cho Report và Báo lỗi: một `fetch` mô phỏng `/admin/reports` và `/admin/app-reports` theo openapi (PR #45) với mã trạng
 * thái và body lỗi `{"error":{code,message,details}}` để `ApiReportsRepository` chạy nguyên vẹn, kể cả bộ chuyển DTO → domain.
 * Chỗ khác server thật: `ReportParty.suspendedUntil` (API-74, `MOCK_PENDING_FIELDS`); `omitPending: true` bỏ trường đó để thử đường
 * của server thật. Server giả cũng trả `GET /admin/users/{userId}` tối thiểu (trạng thái, đình chỉ, lịch sử report về người này) cho drawer Report.
 */
/** Trường tùy chọn mà `omitPending: true` bỏ để thử đường dự phòng (server không trả). */
export const MOCK_PENDING_FIELDS = ['ReportParty.suspendedUntil (API-74)'] as const

export interface MockServerOptions {
  storage?: StorageLike | null
  now?: () => number
  /** Độ trễ mỗi yêu cầu (ms); mặc định 0. */
  latencyMs?: number
  store?: MockStore
  /** Danh bạ người dùng; mặc định đọc từ dữ liệu mẫu của chính mock này. */
  directory?: AccountDirectory
  /** Bỏ các trường tạm (API-74) như server thật hiện nay. */
  omitPending?: boolean
  /** `empty` (danh sách rỗng), `error` (500), `forbidden` (403 `ADMIN_REQUIRED`): thử trạng thái của trang (`?mockScenario=`). */
  scenario?: string | null
}

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const fail = (status: number, code: string, details: unknown = {}) => reply(status, { error: { code, message: code, details } })
const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve())

const REASONS = ['spam', 'offensive_name', 'impersonation', 'inappropriate_avatar', 'other']
/** Enum `sort` của `GET /admin/reports` (openapi); giá trị khác → 422. `/admin/app-reports` không có tham số sắp xếp. */
const USER_REPORT_SORTS: readonly string[] = ['createdAt:asc', 'createdAt:desc'] satisfies readonly UserReportSortParam[]
const CATEGORIES = ['bug', 'wrong_content', 'suggestion', 'other']
const SOURCES = ['settings', 'shake']
const DATE = /^\d{4}-\d{2}-\d{2}$/
const BULK_MAX = 100
const NO_USER = '00000000-0000-4000-8000-000000000000'

export function createMockReportsServer(options: MockServerOptions = {}) {
  const now = options.now ?? Date.now
  const store = options.store ?? createMockStore({ storage: options.storage ?? null, now })
  const directory = options.directory ?? createFixtureDirectory(store, now)
  const latency = options.latencyMs ?? 0
  const omitPending = options.omitPending ?? false
  const empty = options.scenario === 'empty'
  const d = () => store.data

  const party = (id: string, entry: DirectoryEntry | null): ReportPartyDto => ({
    userId: id,
    fullName: entry?.fullName ?? null,
    username: entry?.username ?? null,
    avatarUrl: entry?.avatarUrl ?? null,
    status: entry ? entry.status : 'deleted',
    // API-74 (không bắt buộc; `omitPending` bỏ để thử server không trả)
    ...(omitPending || entry?.status !== 'suspended' ? {} : { suspendedUntil: entry.suspendedUntil }),
  })

  const group = (q: URLSearchParams): 'open' | 'closed' | null => (q.get('status') === 'open' ? 'open' : q.get('status') === 'closed' ? 'closed' : null)

  /** C15: `from`/`to` là ngày theo giờ Việt Nam, tính cả hai đầu. */
  const inRange = (createdAt: string, q: URLSearchParams) => {
    const day = todayVn(Date.parse(createdAt))
    const from = q.get('from')
    const to = q.get('to')
    return (!from || day >= from) && (!to || day <= to)
  }

  const badQuery = (q: URLSearchParams): Response | null => {
    const from = q.get('from')
    const to = q.get('to')
    if ((from && !DATE.test(from)) || (to && !DATE.test(to)) || (from && to && from > to)) return fail(422, 'VALIDATION_FAILED', [{ field: 'from', code: 'INVALID' }])
    const page = Number(q.get('page') ?? 1)
    const limit = Number(q.get('limit') ?? 20)
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) return fail(422, 'VALIDATION_FAILED', [{ field: 'limit', code: 'INVALID' }])
    return null
  }

  function sortAndPage<T extends { createdAt: string }>(rows: T[], q: URLSearchParams) {
    const dir = (q.get('sort') ?? 'createdAt:desc').split(':')[1] === 'asc' ? 1 : -1
    const sorted = [...rows].sort((a, b) => dir * (Date.parse(a.createdAt) - Date.parse(b.createdAt)))
    const page = Number(q.get('page') ?? 1)
    const limit = Number(q.get('limit') ?? 20)
    return { items: sorted.slice((page - 1) * limit, page * limit), total: sorted.length, page, limit }
  }

  /** Report còn mở về tài khoản đã xóa hẳn tự đóng (UC-29 E1). */
  async function autoCloseDeleted(): Promise<void> {
    let changed = false
    for (const r of d().userReports) {
      if (r.status !== 'open') continue
      if ((await directory.lookup(r.targetId)) === null) {
        r.status = 'dismissed'
        r.resolvedAt = new Date(now()).toISOString()
        changed = true
      }
    }
    if (changed) store.save()
  }

  const countsOf = () => (empty ? { open: 0, closed: 0 } : { open: d().userReports.filter((r) => r.status === 'open').length, closed: d().userReports.filter((r) => r.status !== 'open').length })
  const appCountsOf = () => (empty ? { open: 0, closed: 0 } : { open: d().appReports.filter((r) => r.status === 'open').length, closed: d().appReports.filter((r) => r.status !== 'open').length })

  async function toUserDto(r: StoredUserReport): Promise<UserReportDto> {
    const [reporter, target] = await Promise.all([directory.lookup(r.reporterId), directory.lookup(r.targetId)])
    return {
      reportId: r.reportId,
      createdAt: r.createdAt,
      reason: r.reason,
      note: r.note,
      status: r.status,
      reporter: party(r.reporterId, reporter),
      reported: party(r.targetId, target),
      openReportsAboutReported: d().userReports.filter((x) => x.targetId === r.targetId && x.status === 'open').length,
      action: r.action ?? (r.status === 'dismissed' ? 'ignore' : null),
      banDays: r.banDays,
      resolvedBy: null,
      resolvedAt: r.resolvedAt,
    }
  }

  async function listUser(q: URLSearchParams): Promise<Response> {
    const g = group(q)
    const reason = q.get('reason')
    if (!g || (reason && !REASONS.includes(reason))) return fail(422, 'VALIDATION_FAILED', [{ field: g ? 'reason' : 'status', code: 'INVALID' }])
    const bad = badQuery(q)
    if (bad) return bad
    const sort = q.get('sort')
    if (sort !== null && !USER_REPORT_SORTS.includes(sort)) return fail(422, 'VALIDATION_FAILED', [{ field: 'sort', code: 'INVALID' }])
    await autoCloseDeleted()
    const rows = empty ? [] : d().userReports.filter((r) => (g === 'open' ? r.status === 'open' : r.status !== 'open') && (!reason || r.reason === reason) && inRange(r.createdAt, q))
    const page = sortAndPage(rows, q)
    const body: UserReportListDto = {
      items: await Promise.all(page.items.map(toUserDto)),
      page: page.page,
      limit: page.limit,
      total: page.total,
      ...(q.get('include') === 'counts' ? { counts: countsOf() } : {}),
    }
    return reply(200, body)
  }

  const findUser = (id: string): StoredUserReport | undefined => d().userReports.find((r) => r.reportId === id)

  async function detailUser(id: string): Promise<Response> {
    await autoCloseDeleted()
    const r = findUser(id)
    return r ? reply(200, await toUserDto(r)) : fail(404, 'REPORT_NOT_FOUND')
  }

  async function ban(id: string, body: Partial<BanBodyDto>): Promise<Response> {
    const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
    const permanent = body.permanent === true
    const details: { field: string; code: string }[] = []
    if (reason === '') details.push({ field: 'reason', code: 'REASON_REQUIRED' })
    else if (reason.length > SUSPEND_REASON_MAX) details.push({ field: 'reason', code: 'REASON_TOO_LONG' })
    if (!permanent && (typeof body.days !== 'number' || !Number.isInteger(body.days) || body.days < 1)) details.push({ field: 'days', code: 'INVALID' })
    if (details.length > 0) return fail(422, 'VALIDATION_FAILED', details)
    await autoCloseDeleted()
    const r = findUser(id)
    if (!r) return fail(404, 'REPORT_NOT_FOUND')
    if (r.status !== 'open') return fail(409, 'REPORT_ALREADY_CLOSED')
    const days = permanent ? null : body.days!
    const outcome = await directory.suspend(r.targetId, { days, reason })
    if (outcome === 'already_suspended') return fail(409, 'ACCOUNT_ALREADY_SUSPENDED')
    if (outcome === 'pending_deletion') return fail(409, 'ACCOUNT_PENDING_DELETION')
    // UC-29 E1: tài khoản đã xóa hẳn, report tự đóng.
    if (outcome === 'not_found') {
      await autoCloseDeleted()
      return fail(409, 'REPORTED_USER_DELETED')
    }
    // POST-2: đóng mọi report đang mở về người này cùng lúc.
    const resolvedAt = new Date(now()).toISOString()
    const closed: string[] = []
    for (const x of d().userReports) {
      if (x.targetId !== r.targetId || x.status !== 'open') continue
      x.status = 'actioned'
      x.action = days === null ? 'ban_permanent' : 'ban_temporary'
      x.banDays = days
      x.resolvedAt = resolvedAt
      closed.push(x.reportId)
    }
    store.save()
    const entry = await directory.lookup(r.targetId)
    const out: BanResultDto = {
      report: { reportId: id, status: 'actioned', resolvedAt },
      user: { userId: r.targetId, status: 'suspended', suspendedUntil: entry?.suspendedUntil ?? null },
      closedReportIds: closed,
      authSync: 'done',
    }
    return reply(200, out)
  }

  async function ignore(id: string): Promise<Response> {
    const r = findUser(id)
    if (!r) return fail(404, 'REPORT_NOT_FOUND')
    if (r.status !== 'open') return fail(409, 'REPORT_ALREADY_CLOSED')
    r.status = 'dismissed'
    r.resolvedAt = new Date(now()).toISOString()
    store.save()
    return reply(200, await toUserDto(r))
  }

  /** API-33: mỗi report xử lý riêng; không có hoặc đã đóng thì vào `skipped`. Tối đa `admin.bulk_max_reports` (100). */
  function ignoreBatch(body: Partial<IgnoreBatchBodyDto>): Response {
    const ids = body.reportIds
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > BULK_MAX || !ids.every((x) => typeof x === 'string')) return fail(422, 'VALIDATION_FAILED', [{ field: 'reportIds', code: 'INVALID' }])
    const out: IgnoreBatchResultDto = { succeeded: [], skipped: [] }
    for (const id of new Set(ids)) {
      const r = findUser(id)
      if (!r) {
        out.skipped.push({ id, reason: 'not_found' })
        continue
      }
      if (r.status !== 'open') {
        out.skipped.push({ id, reason: 'already_closed' })
        continue
      }
      r.status = 'dismissed'
      r.resolvedAt = new Date(now()).toISOString()
      out.succeeded.push(id)
    }
    store.save()
    return reply(200, out)
  }

  /** `GET /admin/users/{userId}` tối thiểu: trạng thái, đình chỉ (API-74) và lịch sử report về người này (GAP-127) cho drawer Report. */
  async function learner(id: string): Promise<Response> {
    const e = await directory.lookup(id)
    if (!e) return fail(404, 'USER_NOT_FOUND')
    // Như backend: report VỀ người này, mới nhất trước, tối đa 10 (total là tổng số).
    const about = (empty ? [] : d().userReports.filter((r) => r.targetId === id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    const body: LearnerDetailDto = {
      user: { userId: id, fullName: e.fullName, username: e.username, avatarUrl: e.avatarUrl, role: 'learner', status: e.status, createdAt: new Date(now()).toISOString(), suspendedUntil: e.status === 'suspended' ? e.suspendedUntil : null },
      starTotal: 0,
      allTimeRank: null,
      currentStreak: 0,
      lessonsCompleted: 0,
      wordsLearned: 0,
      finalTestsPassed: 0,
      reportsAbout: { total: about.length, openCount: about.filter((r) => r.status === 'open').length, items: await Promise.all(about.slice(0, 10).map(toUserDto)) },
      reportsBy: { total: 0, items: [] },
      activity: [],
    }
    return reply(200, body)
  }

  async function toAppDto(r: StoredAppReport): Promise<AppReportDto> {
    const entry = r.reporterId ? await directory.lookup(r.reporterId) : null
    return {
      reportId: r.reportId,
      userId: r.reporterId ?? NO_USER,
      category: r.category,
      message: r.message,
      source: r.source,
      context: { ...r.context },
      questionId: r.related?.type === 'question' ? r.related.id : null,
      clipId: r.related?.type === 'clip' ? r.related.id : null,
      reporter: r.reporterId && entry ? party(r.reporterId, entry) : null,
      related: r.related ? { type: r.related.type, id: r.related.id, title: r.related.title, status: 'active' } : null,
      screenshot: r.screenshot ? { url: r.screenshot.url, expiresAt: new Date(now() + 5 * 60_000).toISOString() } : null,
      status: r.status,
      resolutionNote: r.resolutionNote,
      resolvedBy: null,
      resolvedAt: r.resolvedAt,
      createdAt: r.createdAt,
    }
  }

  async function listApp(q: URLSearchParams): Promise<Response> {
    const g = group(q)
    const category = q.get('category')
    const source = q.get('source')
    if (!g || (category && !CATEGORIES.includes(category)) || (source && !SOURCES.includes(source))) return fail(422, 'VALIDATION_FAILED', [{ field: 'query', code: 'INVALID' }])
    const bad = badQuery(q)
    if (bad) return bad
    const rows = empty ? [] : d().appReports.filter((r) => (g === 'open' ? r.status === 'open' : r.status !== 'open') && (!category || r.category === category) && (!source || r.source === source) && inRange(r.createdAt, q))
    // openapi không có tham số sắp xếp cho báo lỗi: luôn mới nhất trước.
    const page = sortAndPage(rows, new URLSearchParams({ page: q.get('page') ?? '1', limit: q.get('limit') ?? '20' }))
    const body: AppReportListDto = {
      items: await Promise.all(page.items.map(toAppDto)),
      page: page.page,
      limit: page.limit,
      total: page.total,
      ...(q.get('include') === 'counts' ? { counts: appCountsOf() } : {}),
    }
    return reply(200, body)
  }

  const findApp = (id: string) => d().appReports.find((r) => r.reportId === id)

  async function detailApp(id: string): Promise<Response> {
    const r = findApp(id)
    return r ? reply(200, await toAppDto(r)) : fail(404, 'APP_REPORT_NOT_FOUND')
  }

  async function closeApp(id: string, status: 'resolved' | 'dismissed', body: Partial<ResolveBodyDto>): Promise<Response> {
    const note = typeof body.note === 'string' ? body.note.trim() : null
    if (note !== null && note.length > 500) return fail(422, 'VALIDATION_FAILED', [{ field: 'note', code: 'TOO_LONG' }])
    const r = findApp(id)
    if (!r) return fail(404, 'APP_REPORT_NOT_FOUND')
    if (r.status !== 'open') return fail(409, 'REPORT_ALREADY_CLOSED')
    r.status = status
    r.resolutionNote = note === '' ? null : note
    r.resolvedAt = new Date(now()).toISOString()
    // DI-7: ảnh chụp bị xóa khi report đóng.
    r.screenshot = null
    store.save()
    return reply(200, await toAppDto(r))
  }

  async function route(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname.replace(/^.*\/v1/, '')
    const method = req.method.toUpperCase()
    const json = async () => (await req.json().catch(() => ({}))) as never
    let m: RegExpMatchArray | null
    if (method === 'GET' && path === '/admin/reports') return listUser(url.searchParams)
    if (method === 'POST' && path === '/admin/reports/ignore-batch') return ignoreBatch(await json())
    if ((m = path.match(/^\/admin\/reports\/([^/]+)(?:\/(ban|ignore))?$/))) {
      if (method === 'GET' && !m[2]) return detailUser(m[1]!)
      if (method === 'POST' && m[2] === 'ban') return ban(m[1]!, await json())
      if (method === 'POST' && m[2] === 'ignore') return ignore(m[1]!)
    }
    if (method === 'GET' && path === '/admin/app-reports') return listApp(url.searchParams)
    if ((m = path.match(/^\/admin\/app-reports\/([^/]+)(?:\/(resolve|dismiss))?$/))) {
      if (method === 'GET' && !m[2]) return detailApp(m[1]!)
      if (method === 'POST' && m[2] === 'resolve') return closeApp(m[1]!, 'resolved', await json())
      if (method === 'POST' && m[2] === 'dismiss') return closeApp(m[1]!, 'dismissed', await json())
    }
    if (method === 'GET' && (m = path.match(/^\/admin\/users\/([^/]+)$/))) return learner(m[1]!)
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
    directory,
  }
}

export type MockReportsServer = ReturnType<typeof createMockReportsServer>
