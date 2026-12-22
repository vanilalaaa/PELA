import type { components } from '@pela/api-contract'
import data from '@pela/fixtures/mock/app-ratings.json'
import { addDays, todayVn } from '@/core/format'
import type { DashboardDto, RatingItemDto, RatingsDto } from '../pendingContracts'

type LogEntry = components['schemas']['AdminLogEntry']

/**
 * SERVER GIẢ cho Dashboard và Đánh giá app (UC-20): một `fetch` mô phỏng `GET /admin/dashboard` và `GET /admin/app-ratings`
 * để các `Api*Repository` thật chạy nguyên vẹn. Số người học, cấp độ, bài học lấy từ CÙNG kho với trang Tài khoản người học
 * (8 seed + 40 mẫu FE); thao tác gần đây lấy từ nhật ký giả của A1, nên bấm một dòng sẽ tìm thấy đúng dòng ở Nhật ký.
 *
 * Chỗ KHÔNG giống server thật (đánh dấu ở đây): `previous` của Dashboard (API-71); `stars`, `range=week`, `reviewer` của
 * Đánh giá app (API-72). Giá trị xác định theo ngày hiện tại (không random).
 */
export const MOCK_PENDING_FIELDS = ['GET /admin/dashboard: previous (API-71)', 'GET /admin/app-ratings: stars, range=week, reviewer (API-72)'] as const

/** Một người học như server giả Dashboard cần thấy (đọc từ kho Tài khoản người học). */
export interface MockLearnerFact {
  userId: string
  fullName: string
  avatarUrl: string | null
  createdAt: string
  cefrLevel: string | null
  status: 'active' | 'suspended' | 'pending_deletion'
  lessonsCompleted: number
}

export interface MockDashboardOptions {
  learners: () => MockLearnerFact[]
  recentActivity: (limit: number) => LogEntry[]
  now?: () => number
  latencyMs?: number
  /**
   * `empty`, `error`, `forbidden`, `authsync` (có tài khoản chưa đồng bộ đình chỉ), `noprevious` (như backend chưa có API-71: không trả
   * `previous`), `error-after-first` (lần gọi thứ hai tới mỗi endpoint trả 500, các lần khác bình thường: thử lỗi khi đổi kỳ hoặc đổi trang).
   */
  scenario?: string | null
}

const RECENT = 10
const TREND_PERIODS = 12
const LESSONS_LAST_MONTH_RATIO = 0.92

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const fail = (status: number, code: string, details: unknown = {}) => reply(status, { error: { code, message: code, details } })
const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve())
const pad = (n: number) => String(n).padStart(12, '0')
const dayOf = (iso: string) => todayVn(Date.parse(iso))
const monthStart = (date: string) => `${date.slice(0, 7)}-01`
const addMonths = (date: string, months: number) => {
  const [y, m] = date.split('-').map(Number) as [number, number]
  const d = new Date(Date.UTC(y, m - 1 + months, 1))
  return d.toISOString().slice(0, 10)
}
/** Thứ Hai của tuần chứa ngày `date` (yyyy-mm-dd). */
const mondayOf = (date: string) => {
  const wd = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, -((wd + 6) % 7))
}

interface MockRating {
  ratingId: string
  userId: string
  stars: number
  comment: string | null
  createdAt: string
}

export function createMockDashboardServer(options: MockDashboardOptions) {
  const now = options.now ?? Date.now
  const latency = options.latencyMs ?? 0
  const scenario = options.scenario ?? null
  const empty = scenario === 'empty'
  const calls = new Map<string, number>()

  const at = (daysAgo: number, time: string) => new Date(`${addDays(todayVn(now()), -daysAgo)}T${time}:00+07:00`).toISOString()
  const ratings = (): MockRating[] =>
    empty
      ? []
      : [
          ...data.seed.map((r) => ({ ratingId: `de5ea700-0000-4000-8000-${pad(r.n)}`, userId: `de5e0000-0000-4000-8000-${pad(r.n)}`, stars: r.stars, comment: r.comment, createdAt: at(r.daysAgo, r.time) })),
          ...data.sample.map((r) => ({ ratingId: `5a3da700-0000-4000-8000-${pad(r.sample)}`, userId: `5a3d0000-0000-4000-8000-${pad(r.sample)}`, stars: r.stars, comment: r.comment, createdAt: at(r.daysAgo, r.time) })),
        ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  const learners = () => (empty ? [] : options.learners())

  const summary = (list: MockRating[]) => {
    const distribution: Record<string, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    for (const r of list) distribution[String(r.stars)] = (distribution[String(r.stars)] ?? 0) + 1
    const average = list.length === 0 ? 0 : Math.round((list.reduce((s, r) => s + r.stars, 0) / list.length) * 10) / 10
    return { average, count: list.length, distribution }
  }

  /** Các mốc kỳ (ngày hoặc đầu tháng) từ `from` tới `to`, và hàm đưa một ngày về mốc của nó. */
  function buckets(range: string, from: string, to: string): { points: string[]; key: (day: string) => string } {
    const monthly = range === 'year'
    const points: string[] = []
    for (let p = from; p <= to; p = monthly ? addMonths(p, 1) : addDays(p, 1)) points.push(p)
    return { points, key: monthly ? monthStart : (d) => d }
  }
  function windowOf(range: string, today: string): { from: string; to: string } {
    if (range === 'month') return { from: addDays(today, -29), to: today }
    if (range === 'year') return { from: addMonths(monthStart(today), -11), to: today }
    return { from: addDays(today, -6), to: today }
  }
  function previousWindow(range: string, from: string): { from: string; to: string } {
    if (range === 'year') return { from: addMonths(from, -12), to: addDays(from, -1) }
    const len = range === 'month' ? 30 : 7
    return { from: addDays(from, -len), to: addDays(from, -1) }
  }
  function series(range: string, from: string, to: string, days: string[]) {
    const { points, key } = buckets(range, range === 'year' ? monthStart(from) : from, to)
    const counts = new Map(points.map((p) => [p, 0]))
    for (const d of days) if (d >= from && d <= to) counts.set(key(d), (counts.get(key(d)) ?? 0) + 1)
    return points.map((period) => ({ period, count: counts.get(period) ?? 0 }))
  }

  function dashboard(q: URLSearchParams): Response {
    const range = q.get('range') ?? 'week'
    if (!['week', 'month', 'year'].includes(range)) return fail(422, 'VALIDATION_FAILED', [{ field: 'range', code: 'INVALID' }])
    const today = todayVn(now())
    const { from, to } = windowOf(range, today)
    const all = learners()
    const created = all.map((l) => dayOf(l.createdAt))
    const cur = series(range, from, to, created)
    const prevWin = previousWindow(range, from)
    const prev = series(range, prevWin.from, prevWin.to, created)
    const byLevel: Record<string, number> = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0, unassigned: 0 }
    for (const l of all) if (l.status === 'active') byLevel[l.cefrLevel ?? 'unassigned'] = (byLevel[l.cefrLevel ?? 'unassigned'] ?? 0) + 1
    const lessons = all.reduce((s, l) => s + l.lessonsCompleted, 0)
    const monthAgo = addDays(today, -30)
    const r = summary(ratings())
    const body: DashboardDto = {
      range,
      from,
      to,
      totalLearners: all.length,
      lessonsCompleted: lessons,
      averageRating: r.average,
      ratingCount: r.count,
      newLearners: cur.reduce((s, p) => s + p.count, 0),
      newLearnerSeries: cur,
      learnersByLevel: byLevel,
      recentActivity: empty ? [] : options.recentActivity(RECENT),
      pendingAuthSync: scenario === 'authsync' ? 2 : 0,
      // PENDING API-71
      previous: scenario === 'noprevious' ? undefined : {
        newLearners: prev.reduce((s, p) => s + p.count, 0),
        newLearnerSeries: prev,
        totalLearners: created.filter((d) => d <= monthAgo).length,
        lessonsCompleted: Math.round(lessons * LESSONS_LAST_MONTH_RATIO),
      },
    }
    return reply(200, body)
  }

  function trend(range: string, list: MockRating[]) {
    const today = todayVn(now())
    let points: string[]
    let key: (day: string) => string
    if (range === 'year') {
      const last = monthStart(today)
      points = Array.from({ length: TREND_PERIODS }, (_, i) => addMonths(last, i - (TREND_PERIODS - 1)))
      key = monthStart
    } else if (range === 'week') {
      // PENDING API-72: kỳ tuần là 7 ngày gần nhất, mỗi điểm một ngày.
      points = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
      key = (d) => d
    } else {
      const last = mondayOf(today)
      points = Array.from({ length: TREND_PERIODS }, (_, i) => addDays(last, (i - (TREND_PERIODS - 1)) * 7))
      key = mondayOf
    }
    const groups = new Map(points.map((p) => [p, [] as number[]]))
    for (const r of list) groups.get(key(dayOf(r.createdAt)))?.push(r.stars)
    return points.map((period) => {
      const s = groups.get(period) ?? []
      return { period, count: s.length, average: s.length === 0 ? null : Math.round((s.reduce((a, b) => a + b, 0) / s.length) * 10) / 10 }
    })
  }

  function appRatings(q: URLSearchParams): Response {
    const range = q.get('range') ?? 'month'
    if (!['week', 'month', 'year'].includes(range)) return fail(422, 'VALIDATION_FAILED', [{ field: 'range', code: 'INVALID' }])
    const page = Number(q.get('page') ?? 1)
    const limit = Number(q.get('limit') ?? 20)
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) return fail(422, 'VALIDATION_FAILED', [{ field: 'limit', code: 'INVALID' }])
    const stars = q.get('stars') ? Number(q.get('stars')) : null
    if (stars !== null && !(Number.isInteger(stars) && stars >= 1 && stars <= 5)) return fail(422, 'VALIDATION_FAILED', [{ field: 'stars', code: 'INVALID' }])
    const all = ratings()
    const filtered = stars === null ? all : all.filter((r) => r.stars === stars)
    const people = new Map(learners().map((l) => [l.userId, l]))
    const items: RatingItemDto[] = filtered.slice((page - 1) * limit, page * limit).map((r) => {
      const who = people.get(r.userId)
      return {
        ratingId: r.ratingId,
        userId: r.userId,
        stars: r.stars,
        comment: r.comment,
        appVersion: data.appVersion,
        createdAt: r.createdAt,
        // PENDING API-72
        reviewer: who ? { userId: who.userId, fullName: who.fullName, avatarUrl: who.avatarUrl } : null,
      }
    })
    const body: RatingsDto = { summary: summary(all), trend: trend(range, all), items, page, limit, total: filtered.length }
    return reply(200, body)
  }

  return {
    fetch: async (req: Request): Promise<Response> => {
      await sleep(latency)
      if (scenario === 'forbidden') return fail(403, 'ADMIN_REQUIRED')
      if (scenario === 'error') return fail(500, 'INTERNAL_ERROR')
      const url = new URL(req.url)
      const path = url.pathname.replace(/^.*\/v1/, '')
      if (scenario === 'error-after-first') {
        const n = (calls.get(path) ?? 0) + 1
        calls.set(path, n)
        if (n === 2) return fail(500, 'INTERNAL_ERROR')
      }
      if (req.method.toUpperCase() === 'GET' && path === '/admin/dashboard') return dashboard(url.searchParams)
      if (req.method.toUpperCase() === 'GET' && path === '/admin/app-ratings') return appRatings(url.searchParams)
      return fail(404, 'NOT_FOUND')
    },
  }
}

/** Đường dẫn do server giả Dashboard phụ trách. */
export const isDashboardPath = (path: string) => path === '/admin/dashboard' || path === '/admin/app-ratings'

export type MockDashboardServer = ReturnType<typeof createMockDashboardServer>
