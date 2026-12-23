import data from '@pela/fixtures/mock/reports-admin.json'
import { addDays, todayVn } from '@/core/format'
import type { AccountDirectory, DirectoryEntry, DirectorySuspend } from './accountDirectory'
import type { AppCategory, AppSource, ReportReason } from '../../application/types'

/** Kho trong bộ nhớ của server giả Report; có thể lưu vào localStorage để sống qua lần tải lại trang. */

export interface StoredUserReport {
  reportId: string
  reporterId: string
  targetId: string
  reason: ReportReason
  note: string | null
  status: 'open' | 'actioned' | 'dismissed'
  createdAt: string
  action: 'ban_temporary' | 'ban_permanent' | null
  banDays: number | null
  resolvedAt: string | null
}

/** Bản ghi báo lỗi trong kho giả (như bảng `app_report`); server giả đổi sang `AdminAppReport` của openapi khi trả. */
export interface StoredAppReport {
  reportId: string
  createdAt: string
  category: AppCategory
  source: AppSource
  message: string
  status: 'open' | 'resolved' | 'dismissed'
  context: { screen: string; appVersion: string; platform: string; device: string; os: string }
  reporterId: string | null
  /** `type` như openapi: `question` | `clip`. */
  related: { type: 'question' | 'clip'; id: string; title: string | null } | null
  /** Ảnh chụp (data URI mẫu); null khi không có hoặc đã xóa khi report đóng (DI-7). */
  screenshot: { url: string } | null
  resolutionNote: string | null
  resolvedAt: string | null
}

export interface StoredAccount extends DirectoryEntry {
  suspendReason: string | null
}

export interface MockData {
  userReports: StoredUserReport[]
  appReports: StoredAppReport[]
  /** Chỉ dùng cho `createFixtureDirectory`. */
  accounts: Record<string, StoredAccount>
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const KEY = 'pela.admin.mock.reports.v2'
const DAY = 86_400_000
const pad = (n: number) => String(n).padStart(12, '0')

/** Id học viên khớp `mockLearnersStore` (seed `de5e0000-…`, mẫu `5a3d0000-…`); `gone:N` là tài khoản đã xóa hẳn. */
export function refId(ref: string): string {
  const [kind, n] = ref.split(':')
  const prefix = kind === 'seed' ? 'de5e0000' : kind === 'sample' ? '5a3d0000' : 'de1e7ed0'
  return `${prefix}-0000-4000-8000-${pad(Number(n))}`
}

export const userReportId = (k: number) => `0e7e0000-0000-4000-8000-${pad(k)}`
export const appReportId = (k: number) => `a99e0000-0000-4000-8000-${pad(k)}`
const dayAt = (nowMs: number, daysAgo: number, time: string) => `${addDays(todayVn(nowMs), -daysAgo)}T${time}:00+07:00`

/** Dữ liệu mẫu ghi `kind` kiểu cũ (`listening_clip`, …): bài nghe là `clip`, còn lại là `question` (openapi `related.type`). */
const toRelated = (x: { kind: string; id: string; title: string | null }): StoredAppReport['related'] => ({ type: x.kind === 'listening_clip' ? 'clip' : 'question', id: x.id, title: x.title })

/** Ảnh chụp mẫu: SVG nhỏ, không có chữ. */
export function screenshotDataUri(seed: number): string {
  const hue = (seed * 47) % 360
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="480" viewBox="0 0 240 480"><rect width="240" height="480" rx="24" fill="hsl(${hue} 60% 92%)"/><rect x="20" y="40" width="200" height="56" rx="12" fill="hsl(${hue} 55% 75%)"/><rect x="20" y="120" width="200" height="120" rx="12" fill="hsl(${hue} 50% 85%)"/><rect x="20" y="264" width="140" height="16" rx="8" fill="hsl(${hue} 40% 70%)"/><rect x="20" y="296" width="180" height="16" rx="8" fill="hsl(${hue} 40% 78%)"/><rect x="60" y="400" width="120" height="40" rx="20" fill="hsl(${hue} 60% 55%)"/></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

export function seedData(nowMs: number): MockData {
  const accounts: Record<string, StoredAccount> = {}
  for (const a of data.accounts) {
    const id = refId(a.ref)
    const left = 'suspendedDaysLeft' in a ? a.suspendedDaysLeft : null
    accounts[id] = {
      userId: id,
      fullName: a.fullName,
      username: a.username,
      avatarUrl: null,
      status: a.status as StoredAccount['status'],
      suspendedUntil: a.status === 'suspended' && left !== null ? new Date(nowMs + (left as number) * DAY).toISOString() : null,
      suspendReason: a.status === 'suspended' ? 'seed' : null,
    }
  }
  const userReports: StoredUserReport[] = data.userReports.map((r) => {
    const createdAt = dayAt(nowMs, r.daysAgo, r.time)
    const closed = r.status !== 'open'
    return {
      reportId: userReportId(r.k),
      reporterId: refId(r.reporter),
      targetId: refId(r.target),
      reason: r.reason as ReportReason,
      note: 'note' in r ? (r.note as string) : null,
      status: r.status as StoredUserReport['status'],
      createdAt,
      action: 'action' in r ? (r.action as StoredUserReport['action']) : null,
      banDays: 'banDays' in r ? (r.banDays as number | null) : null,
      resolvedAt: closed ? new Date(Date.parse(createdAt) + 2 * 3_600_000).toISOString() : null,
    }
  })
  const appReports: StoredAppReport[] = data.appReports.map((r) => {
    const createdAt = dayAt(nowMs, r.daysAgo, r.time)
    const closed = r.status !== 'open'
    return {
      reportId: appReportId(r.k),
      createdAt,
      category: r.category as AppCategory,
      source: r.source as AppSource,
      message: r.message,
      status: r.status as StoredAppReport['status'],
      context: { screen: r.screen, appVersion: r.appVersion, platform: r.platform, device: r.device, os: r.os },
      reporterId: r.reporter ? refId(r.reporter) : null,
      related: 'related' in r && r.related ? toRelated(r.related as { kind: string; id: string; title: string | null }) : null,
      screenshot: 'screenshot' in r && r.screenshot ? { url: screenshotDataUri(r.k) } : null,
      resolutionNote: 'resolutionNote' in r ? (r.resolutionNote as string) : null,
      resolvedAt: closed ? new Date(Date.parse(createdAt) + 3_600_000).toISOString() : null,
    }
  })
  return { userReports, appReports, accounts }
}

export interface MockStore {
  data: MockData
  save(): void
  reset(): void
}

export function createMockStore(opts: { storage?: StorageLike | null; now?: () => number } = {}): MockStore {
  const now = opts.now ?? Date.now
  const storage = opts.storage ?? null
  let loaded: MockData | null = null
  if (storage) {
    try {
      const raw = storage.getItem(KEY)
      if (raw) loaded = JSON.parse(raw) as MockData
    } catch {
      loaded = null
    }
  }
  const store: MockStore = {
    data: loaded ?? seedData(now()),
    save() {
      try {
        storage?.setItem(KEY, JSON.stringify(store.data))
      } catch {
        // đầy bộ nhớ hoặc bị chặn: mock vẫn chạy trong phiên này
      }
    },
    reset() {
      store.data = seedData(now())
      store.save()
    },
  }
  return store
}

/** Danh bạ chạy riêng: đọc và ghi `store.data.accounts` (đình chỉ ở đây không lan sang mock khác). */
export function createFixtureDirectory(store: MockStore, now: () => number = Date.now): AccountDirectory {
  return {
    async lookup(userId) {
      const a = store.data.accounts[userId]
      return a ? { userId: a.userId, fullName: a.fullName, username: a.username, avatarUrl: a.avatarUrl, status: a.status, suspendedUntil: a.suspendedUntil } : null
    },
    async suspend(userId, spec): Promise<DirectorySuspend> {
      const a = store.data.accounts[userId]
      if (!a) return 'not_found'
      if (a.status === 'pending_deletion') return 'pending_deletion'
      if (a.status === 'suspended') return 'already_suspended'
      a.status = 'suspended'
      a.suspendedUntil = spec.days === null ? null : new Date(now() + spec.days * DAY).toISOString()
      a.suspendReason = spec.reason
      store.save()
      return 'ok'
    },
  }
}
