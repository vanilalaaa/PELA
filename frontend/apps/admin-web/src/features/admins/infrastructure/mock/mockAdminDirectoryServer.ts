import type { components } from '@pela/api-contract'
import data from '@pela/fixtures/mock/admin-directory.json'
import { normalizeVi, todayVn } from '@/core/format'

type AdminRow = components['schemas']['AdminUserRow']
type LogEntry = components['schemas']['AdminLogEntry']

/**
 * SERVER GIẢ cho Danh bạ Admin, Hồ sơ của tôi và Nhật ký: một `fetch` mô phỏng `/admin/me`, `/admin/admins`,
 * `/admin/admins/{id}`, `/admin/activity-log` và `/account/avatar` (đều có trong openapi) để các `Api*Repository` thật chạy
 * nguyên vẹn. Dữ liệu mẫu ở `@pela/fixtures/mock/admin-directory.json` (mẫu cố định do FE tạo, không random).
 *
 * Chỗ KHÔNG giống server thật, đánh dấu ở đây: `actionType` nhận danh sách phân tách bằng dấu phẩy để mô phỏng lọc theo nhóm
 * (API-69, server thật chỉ nhận một loại); `detail` của dữ liệu mẫu có nhiều hình dạng để thử cả hai nhánh của hộp Chi tiết (API-70).
 */
export const MOCK_PENDING_BEHAVIOURS = ['activity-log: actionType accepts a comma-separated list (API-69)'] as const

/** Kịch bản thử lỗi, chọn bằng `?mockScenario=` ở lần tải trang (chỉ bản chạy mock). */
export type AdminDirectoryScenario = 'empty' | 'error' | 'forbidden' | 'noactivity'
export const ADMIN_DIRECTORY_SCENARIOS: readonly AdminDirectoryScenario[] = ['empty', 'error', 'forbidden', 'noactivity']

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface MockAdminDirectoryOptions {
  storage?: StorageLike | null
  now?: () => number
  latencyMs?: number
  scenario?: string | null
  /** Tạo URL cho ảnh vừa tải lên (mặc định `URL.createObjectURL`; test đặt riêng). */
  avatarUrlFor?: (file: Blob) => string
}

const KEY = 'pela.admin.mock.directory.v1'
const MINUTE = 60_000
const NAME_MAX = 100
const ME = data.admins[0]!.userId

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const fail = (status: number, code: string, details: unknown = {}) => reply(status, { error: { code, message: code, details } })
const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve())

interface StoredAdmin extends AdminRow {
  fullName: string
}

export function createMockAdminDirectoryServer(options: MockAdminDirectoryOptions = {}) {
  const now = options.now ?? Date.now
  const latency = options.latencyMs ?? 0
  const scenario = options.scenario ?? null
  const storage = options.storage ?? null

  const base = (): StoredAdmin[] =>
    data.admins.map((a) => ({ userId: a.userId, fullName: a.fullName, email: a.email, username: a.username, avatarUrl: null, role: 'admin', status: 'active', createdAt: a.createdAt }))
  let admins = base()
  const persisted = (() => {
    try {
      const raw = storage?.getItem(KEY)
      return raw ? (JSON.parse(raw) as Record<string, { fullName: string }>) : null
    } catch {
      return null
    }
  })()
  if (persisted) admins = admins.map((a) => ({ ...a, fullName: persisted[a.userId]?.fullName ?? a.fullName }))
  const save = () => {
    try {
      storage?.setItem(KEY, JSON.stringify(Object.fromEntries(admins.map((a) => [a.userId, { fullName: a.fullName }]))))
    } catch {
      // Kho đầy hoặc bị chặn: bỏ qua, dữ liệu mẫu vẫn đúng trong phiên.
    }
  }

  const nameOf = (id: string) => admins.find((a) => a.userId === id)?.fullName ?? null
  const seedLog = (): LogEntry[] =>
    data.schedule.map(([adminIdx, templateIdx, minutesAgo], i) => {
      const tpl = data.templates[templateIdx!]!
      const adminId = data.admins[adminIdx!]!.userId
      return {
        logId: `10600000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
        adminId,
        adminName: null,
        actionType: tpl.actionType,
        targetEntity: tpl.targetEntity,
        targetId: tpl.targetId,
        detail: tpl.detail,
        actedAt: new Date(now() - minutesAgo! * MINUTE).toISOString(),
      }
    })
  let log = seedLog()
  let logSeq = log.length

  const withName = (e: LogEntry): LogEntry => ({ ...e, adminName: nameOf(e.adminId) })
  const sorted = () => [...log].sort((a, b) => Date.parse(b.actedAt) - Date.parse(a.actedAt))

  const blocked = (): Response | null => {
    if (scenario === 'forbidden') return fail(403, 'ADMIN_REQUIRED')
    if (scenario === 'error') return fail(500, 'INTERNAL_ERROR')
    return null
  }

  function listAdmins(q: URLSearchParams): Response {
    const needle = normalizeVi((q.get('q') ?? '').trim())
    const rows = scenario === 'empty' ? [] : admins.filter((a) => needle === '' || normalizeVi(`${a.fullName} ${a.email ?? ''} ${a.username ?? ''}`).includes(needle))
    return reply(200, { items: rows.map((a) => ({ ...a })) })
  }

  function getAdmin(id: string): Response {
    const a = admins.find((x) => x.userId === id)
    if (!a) return fail(404, 'USER_NOT_FOUND')
    const recent = scenario === 'noactivity' ? [] : sorted().filter((e) => e.adminId === id).slice(0, 20).map(withName)
    return reply(200, { admin: { ...a }, recentActions: recent })
  }

  function activity(q: URLSearchParams): Response {
    const from = q.get('from')
    const to = q.get('to')
    if (from && to && from > to) return fail(422, 'VALIDATION_FAILED', [{ field: 'from', code: 'RANGE_INVALID' }])
    const limit = Number(q.get('limit') ?? 20)
    const page = Number(q.get('page') ?? 1)
    if (!Number.isInteger(limit) || limit < 1 || limit > 100 || !Number.isInteger(page) || page < 1) return fail(422, 'VALIDATION_FAILED', [{ field: 'limit', code: 'INVALID' }])
    const adminId = q.get('adminId')
    const types = (q.get('actionType') ?? '').split(',').filter(Boolean)
    let rows = scenario === 'empty' ? [] : sorted()
    rows = rows.filter((e) => {
      if (adminId && e.adminId !== adminId) return false
      if (types.length > 0 && !types.includes(e.actionType)) return false
      const day = todayVn(Date.parse(e.actedAt))
      if (from && day < from) return false
      if (to && day > to) return false
      return true
    })
    return reply(200, { items: rows.slice((page - 1) * limit, page * limit).map(withName), page, limit, total: rows.length })
  }

  async function patchMe(req: Request): Promise<Response> {
    const body = (await req.json().catch(() => ({}))) as { fullName?: unknown }
    const name = typeof body.fullName === 'string' ? body.fullName.trim() : ''
    if (name === '') return fail(422, 'VALIDATION_FAILED', [{ field: 'fullName', code: 'REQUIRED' }])
    if (name.length > NAME_MAX) return fail(422, 'VALIDATION_FAILED', [{ field: 'fullName', code: 'TOO_LONG' }])
    // Tên đặc biệt để thử lỗi lúc lưu (chỉ có ở bản mock).
    if (name === 'ERROR500') return fail(500, 'INTERNAL_ERROR')
    if (name === 'ERROR422') return fail(422, 'VALIDATION_FAILED', [{ field: 'fullName', code: 'INVALID' }])
    const me = admins.find((a) => a.userId === ME)!
    const before = me.fullName
    me.fullName = name
    logSeq += 1
    log = [
      ...log,
      {
        logId: `10600000-0000-4000-8000-${String(logSeq).padStart(12, '0')}`,
        adminId: ME,
        adminName: null,
        actionType: 'admin.update_profile',
        targetEntity: 'user',
        targetId: ME,
        detail: { before: { fullName: before }, after: { fullName: name } },
        actedAt: new Date(now()).toISOString(),
      },
    ]
    save()
    return reply(200, { ...me })
  }

  async function uploadAvatar(req: Request): Promise<Response> {
    const form = await req.formData().catch(() => null)
    const file = form?.get('file')
    if (!(file instanceof Blob)) return fail(422, 'VALIDATION_FAILED', [{ field: 'file', code: 'REQUIRED' }])
    if (file.type !== 'image/png' && file.type !== 'image/jpeg') return fail(422, 'AVATAR_UNSUPPORTED_TYPE')
    if (file.size > data.avatarMaxBytes) return fail(422, 'AVATAR_TOO_LARGE', { maxBytes: data.avatarMaxBytes })
    const me = admins.find((a) => a.userId === ME)!
    me.avatarUrl = (options.avatarUrlFor ?? ((f: Blob) => URL.createObjectURL(f)))(file)
    return reply(200, { userId: me.userId, email: me.email, hasPassword: true, fullName: me.fullName, username: me.username, avatarUrl: me.avatarUrl, status: 'active' })
  }

  async function route(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname.replace(/^.*\/v1/, '')
    const method = req.method.toUpperCase()
    if (method === 'POST' && path === '/account/avatar') return uploadAvatar(req)
    const gate = blocked()
    if (gate) return gate
    let m: RegExpMatchArray | null
    if (path === '/admin/me') {
      if (method === 'GET') {
        const me = admins.find((a) => a.userId === ME)!
        return reply(200, { userId: me.userId, email: me.email, fullName: me.fullName, username: me.username, avatarUrl: me.avatarUrl, role: 'admin', status: 'active', timezone: data.timezone })
      }
      if (method === 'PATCH') return patchMe(req)
    }
    if (method === 'GET' && path === '/admin/admins') return listAdmins(url.searchParams)
    if (method === 'GET' && (m = path.match(/^\/admin\/admins\/([^/]+)$/))) return getAdmin(m[1]!)
    if (method === 'GET' && path === '/admin/activity-log') return activity(url.searchParams)
    return fail(404, 'NOT_FOUND')
  }

  return {
    fetch: async (input: Request): Promise<Response> => {
      await sleep(latency)
      return route(input)
    },
    /** Id của Admin đang đăng nhập trong mock (khớp `admin-auth.json`). */
    meId: ME,
    /** `limit` thao tác mới nhất kèm tên Admin, cho server giả Dashboard (Hoạt động gần đây dẫn sang đúng dòng ở Nhật ký). */
    recentActivity: (limit: number): LogEntry[] => sorted().slice(0, limit).map(withName),
    reset() {
      admins = base()
      log = seedLog()
      logSeq = log.length
      save()
    },
  }
}

export type MockAdminDirectoryServer = ReturnType<typeof createMockAdminDirectoryServer>
