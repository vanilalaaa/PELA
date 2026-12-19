import { SUSPEND_REASON_MAX } from '@/core/ui/lib/suspension'
import type { AccountDirectory, DirectoryEntry } from './accountDirectory'
import { createFixtureDirectory, createMockStore, type MockStore, type StorageLike, type StoredAppReport, type StoredUserReport } from './mockReportsStore'
import type {
  AppReportDto,
  AppReportListDto,
  BanBodyDto,
  BanResultDto,
  IgnoreBatchBodyDto,
  IgnoreBatchResultDto,
  ReportCountsDto,
  ReportIdResultDto,
  ReportPersonDto,
  ReportTargetDto,
  ResolveBodyDto,
  UserReportDto,
  UserReportListDto,
} from '../pendingContracts'

/**
 * SERVER GIẢ cho Report và Báo lỗi: một `fetch` mô phỏng `/admin/reports` và `/admin/app-reports` (Bảng 6.13) với mã trạng thái và
 * body lỗi `{"error":{code,message,details}}` để `ApiReportsRepository` chạy nguyên vẹn, kể cả bộ chuyển DTO → domain.
 * `MOCK_PENDING_ENDPOINTS` là chỗ DUY NHẤT liệt kê endpoint chưa có trong openapi (API-45…49); `MOCK_ONLY_ENDPOINTS` là endpoint
 * không có trong thiết kế (API-33): ở chế độ API thật giao diện ẩn thao tác tương ứng.
 */
export const MOCK_PENDING_ENDPOINTS = [
  'GET /admin/reports',
  'GET /admin/reports/{reportId}',
  'POST /admin/reports/{reportId}/ban',
  'POST /admin/reports/{reportId}/ignore',
  'GET /admin/app-reports',
  'GET /admin/app-reports/{reportId}',
  'POST /admin/app-reports/{reportId}/resolve',
  'POST /admin/app-reports/{reportId}/dismiss',
] as const
export const MOCK_ONLY_ENDPOINTS = ['POST /admin/reports/ignore-batch'] as const

export interface MockServerOptions {
  storage?: StorageLike | null
  now?: () => number
  /** Độ trễ mỗi yêu cầu (ms); mặc định 0. */
  latencyMs?: number
  store?: MockStore
  /** Danh bạ người dùng; mặc định đọc từ dữ liệu mẫu của chính mock này. */
  directory?: AccountDirectory
}

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const fail = (status: number, code: string, details: unknown = {}) => reply(status, { error: { code, message: code, details } })
const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve())

const REASONS = ['spam', 'offensive_name', 'impersonation', 'inappropriate_avatar', 'other']
const CATEGORIES = ['bug', 'wrong_content', 'suggestion', 'other']
const SOURCES = ['settings', 'shake']

export function createMockReportsServer(options: MockServerOptions = {}) {
  const now = options.now ?? Date.now
  const store = options.store ?? createMockStore({ storage: options.storage ?? null, now })
  const directory = options.directory ?? createFixtureDirectory(store, now)
  const latency = options.latencyMs ?? 0
  const d = () => store.data

  const person = (id: string, entry: DirectoryEntry | null): ReportPersonDto => ({ userId: id, fullName: entry?.fullName ?? null, avatarUrl: entry?.avatarUrl ?? null })
  const targetOf = (id: string, entry: DirectoryEntry | null): ReportTargetDto => ({
    ...person(id, entry),
    username: entry?.username ?? null,
    status: entry ? entry.status : 'deleted',
    suspendedUntil: entry?.status === 'suspended' ? entry.suspendedUntil : null,
  })

  const group = (q: URLSearchParams): 'open' | 'closed' | null => (q.get('status') === 'open' ? 'open' : q.get('status') === 'closed' ? 'closed' : null)
  const inRange = (createdAt: string, q: URLSearchParams) => {
    const from = q.get('from') ? Date.parse(q.get('from')!) : -Infinity
    const to = q.get('to') ? Date.parse(q.get('to')!) : Infinity
    const at = Date.parse(createdAt)
    return at >= from && at < to
  }
  function sortAndPage<T extends { createdAt: string }>(rows: T[], q: URLSearchParams): { items: T[]; total: number } {
    const dir = (q.get('sort') ?? 'createdAt:desc').split(':')[1] === 'asc' ? 1 : -1
    const sorted = [...rows].sort((a, b) => dir * (Date.parse(a.createdAt) - Date.parse(b.createdAt)))
    const page = Math.max(1, Number(q.get('page') ?? 1))
    const pageSize = Math.min(100, Math.max(1, Number(q.get('pageSize') ?? 20)))
    return { items: sorted.slice((page - 1) * pageSize, page * pageSize), total: sorted.length }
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

  const countsOf = (): ReportCountsDto => ({
    open: d().userReports.filter((r) => r.status === 'open').length,
    closed: d().userReports.filter((r) => r.status !== 'open').length,
  })
  const appCountsOf = (): ReportCountsDto => ({
    open: d().appReports.filter((r) => r.status === 'open').length,
    closed: d().appReports.filter((r) => r.status !== 'open').length,
  })

  async function toUserDto(r: StoredUserReport): Promise<UserReportDto> {
    const [reporter, target] = await Promise.all([directory.lookup(r.reporterId), directory.lookup(r.targetId)])
    return {
      reportId: r.reportId,
      createdAt: r.createdAt,
      reason: r.reason,
      note: r.note,
      status: r.status,
      reporter: person(r.reporterId, reporter),
      target: targetOf(r.targetId, target),
      openReportsAboutTarget: d().userReports.filter((x) => x.targetId === r.targetId && x.status === 'open').length,
      action: r.action,
      banDays: r.banDays,
      resolvedAt: r.resolvedAt,
    }
  }

  async function listUser(q: URLSearchParams): Promise<Response> {
    const g = group(q)
    const reason = q.get('reason')
    if (!g || (reason && !REASONS.includes(reason))) return fail(422, 'VALIDATION_FAILED', [{ field: g ? 'reason' : 'status', code: 'INVALID' }])
    await autoCloseDeleted()
    const rows = d().userReports.filter((r) => (g === 'open' ? r.status === 'open' : r.status !== 'open') && (!reason || r.reason === reason) && inRange(r.createdAt, q))
    const page = sortAndPage(rows, q)
    const body: UserReportListDto = { items: await Promise.all(page.items.map(toUserDto)), total: page.total, counts: countsOf() }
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
    const details: { field: string; code: string }[] = []
    if (reason === '') details.push({ field: 'reason', code: 'REASON_REQUIRED' })
    else if (reason.length > SUSPEND_REASON_MAX) details.push({ field: 'reason', code: 'REASON_TOO_LONG' })
    if (body.days !== null && (typeof body.days !== 'number' || !Number.isInteger(body.days) || body.days < 1)) details.push({ field: 'days', code: 'INVALID' })
    if (details.length > 0) return fail(422, 'VALIDATION_FAILED', details)
    await autoCloseDeleted()
    const r = findUser(id)
    if (!r) return fail(404, 'REPORT_NOT_FOUND')
    if (r.status !== 'open') return fail(409, 'REPORT_ALREADY_CLOSED')
    const days = body.days ?? null
    const outcome = await directory.suspend(r.targetId, { days, reason })
    if (outcome === 'already_suspended') return fail(409, 'ACCOUNT_ALREADY_SUSPENDED')
    if (outcome === 'pending_deletion') return fail(409, 'ACCOUNT_PENDING_DELETION')
    if (outcome === 'not_found') return fail(409, 'REPORT_ALREADY_CLOSED')
    // POST-2: đóng mọi report đang mở về người này cùng lúc.
    const resolvedAt = new Date(now()).toISOString()
    let closed = 0
    for (const x of d().userReports) {
      if (x.targetId !== r.targetId || x.status !== 'open') continue
      x.status = 'actioned'
      x.action = days === null ? 'ban_permanent' : 'ban_temporary'
      x.banDays = days
      x.resolvedAt = resolvedAt
      closed += 1
    }
    store.save()
    const entry = await directory.lookup(r.targetId)
    const out: BanResultDto = { suspendedUntil: entry?.suspendedUntil ?? null, closedReports: closed }
    return reply(200, out)
  }

  function ignore(id: string): Response {
    const r = findUser(id)
    if (!r) return fail(404, 'REPORT_NOT_FOUND')
    if (r.status !== 'open') return fail(409, 'REPORT_ALREADY_CLOSED')
    r.status = 'dismissed'
    r.resolvedAt = new Date(now()).toISOString()
    store.save()
    const out: ReportIdResultDto = { reportId: id }
    return reply(200, out)
  }

  function ignoreBatch(body: Partial<IgnoreBatchBodyDto>): Response {
    if (!Array.isArray(body.reportIds) || body.reportIds.length === 0 || !body.reportIds.every((x) => typeof x === 'string')) return fail(422, 'VALIDATION_FAILED', [{ field: 'reportIds', code: 'REQUIRED' }])
    let ignored = 0
    for (const id of new Set(body.reportIds)) {
      const r = findUser(id)
      if (!r || r.status !== 'open') continue
      r.status = 'dismissed'
      r.resolvedAt = new Date(now()).toISOString()
      ignored += 1
    }
    store.save()
    const out: IgnoreBatchResultDto = { ignored }
    return reply(200, out)
  }

  async function toAppDto(r: StoredAppReport): Promise<AppReportDto> {
    const entry = r.reporterId ? await directory.lookup(r.reporterId) : null
    const { reporterId, ...rest } = r
    return { ...rest, reporter: reporterId && entry ? person(reporterId, entry) : null }
  }

  async function listApp(q: URLSearchParams): Promise<Response> {
    const g = group(q)
    const category = q.get('category')
    const source = q.get('source')
    if (!g || (category && !CATEGORIES.includes(category)) || (source && !SOURCES.includes(source))) return fail(422, 'VALIDATION_FAILED', [{ field: 'query', code: 'INVALID' }])
    const rows = d().appReports.filter((r) => (g === 'open' ? r.status === 'open' : r.status !== 'open') && (!category || r.category === category) && (!source || r.source === source) && inRange(r.createdAt, q))
    const page = sortAndPage(rows, q)
    const body: AppReportListDto = { items: await Promise.all(page.items.map(toAppDto)), total: page.total, counts: appCountsOf() }
    return reply(200, body)
  }

  const findApp = (id: string) => d().appReports.find((r) => r.reportId === id)

  async function detailApp(id: string): Promise<Response> {
    const r = findApp(id)
    return r ? reply(200, await toAppDto(r)) : fail(404, 'REPORT_NOT_FOUND')
  }

  function closeApp(id: string, status: 'resolved' | 'dismissed', note: string | null): Response {
    const r = findApp(id)
    if (!r) return fail(404, 'REPORT_NOT_FOUND')
    if (r.status !== 'open') return fail(409, 'REPORT_ALREADY_CLOSED')
    r.status = status
    r.resolutionNote = status === 'resolved' ? note : null
    r.resolvedAt = new Date(now()).toISOString()
    // DI-7: ảnh chụp bị xóa khi report đóng.
    r.screenshot = null
    r.screenshotRemoved = true
    store.save()
    const out: ReportIdResultDto = { reportId: id }
    return reply(200, out)
  }

  function resolveApp(id: string, body: Partial<ResolveBodyDto>): Response {
    const note = typeof body.note === 'string' ? body.note.trim() : null
    if (note !== null && note.length > 500) return fail(422, 'VALIDATION_FAILED', [{ field: 'note', code: 'TOO_LONG' }])
    return closeApp(id, 'resolved', note === '' ? null : note)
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
      if (method === 'POST' && m[2] === 'resolve') return resolveApp(m[1]!, await json())
      if (method === 'POST' && m[2] === 'dismiss') return closeApp(m[1]!, 'dismissed', null)
    }
    return fail(404, 'NOT_FOUND')
  }

  return {
    fetch: async (input: Request): Promise<Response> => {
      await sleep(latency)
      return route(input)
    },
    store,
    directory,
  }
}

export type MockReportsServer = ReturnType<typeof createMockReportsServer>
