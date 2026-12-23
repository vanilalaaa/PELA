import data from '@pela/fixtures/mock/learners-admin.json'
import { addDays, normalizeVi, todayVn } from '@/core/format'
import type { ActivitySource, CefrLevel } from '../../application/types'
import type { LearnerActivityDto } from '../learnersDtos'

/** Lý do report (5 lý do theo SRS), dùng chung với kho Report giả. */
export type ReportReasonDto = 'spam' | 'offensive_name' | 'impersonation' | 'inappropriate_avatar' | 'other'

/** Bản ghi tài khoản trong kho giả (phẳng, như một dòng bảng `users` + số bài); server giả đổi sang `AdminUserRow` khi trả. */
export interface StoredUserDto {
  userId: string
  fullName: string
  email: string
  avatarUrl: string | null
  createdAt: string
  cefrLevel: CefrLevel | null
  lessonsCompleted: number
  status: 'active' | 'suspended' | 'pending_deletion'
  /** Chỉ khi `suspended`; null = vĩnh viễn. */
  suspendedUntil: string | null
  suspendReason: string | null
  /** Chỉ khi `pending_deletion`: ngày xóa vĩnh viễn (BR-33). */
  deletionScheduledAt: string | null
}

/** Kho trong bộ nhớ của server giả Tài khoản người học; có thể lưu vào localStorage để sống qua lần tải lại trang. */

export interface StoredLearner {
  dto: StoredUserDto
  username: string | null
  stars: number
  streakDays: number
  activity: LearnerActivityDto[]
}

export interface StoredReport {
  reportId: string
  reporterId: string
  targetId: string
  reason: ReportReasonDto
  status: 'open' | 'actioned' | 'dismissed'
  createdAt: string
}

export interface MockData {
  learners: Record<string, StoredLearner>
  /** Thứ tự tạo (ổn định cho sắp xếp bằng nhau). */
  order: string[]
  reports: StoredReport[]
  /** Id thuộc tài khoản Admin: server coi như không tồn tại (UC-16 E1). */
  adminIds: string[]
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const KEY = 'pela.admin.mock.learners.v2'
const DAY = 86_400_000
const SOURCES: Exclude<ActivitySource, 'other'>[] = ['lesson', 'daily', 'listening', 'writing', 'weekly', 'final_test']
const STATUSES: StoredReport['status'][] = ['open', 'actioned', 'dismissed']
const REASONS: ReportReasonDto[] = ['spam', 'offensive_name', 'impersonation', 'inappropriate_avatar', 'other']

const pad = (n: number) => String(n).padStart(12, '0')
export const seedId = (n: number) => `de5e0000-0000-4000-8000-${pad(n)}`
export const sampleId = (n: number) => `5a3d0000-0000-4000-8000-${pad(n)}`
const refId = (userSeq: number, j: number) => `ac710000-0000-4000-8000-${pad(userSeq * 100 + j)}`
const reportId = (k: number) => `de5e7e00-0000-4000-8000-${pad(k)}`

/** Mốc 08:00 (giờ Việt Nam) của ngày cách hôm nay `daysAgo` ngày; âm = tương lai. */
const dayAt = (nowMs: number, daysAgo: number, time = '08:00') => `${addDays(todayVn(nowMs), -daysAgo)}T${time}:00+07:00`

function activityFor(userSeq: number, lessons: number, nowMs: number): LearnerActivityDto[] {
  if (lessons === 0) return []
  return Array.from({ length: Math.min(6, lessons) }, (_, j) => {
    const source = SOURCES[(userSeq + j) % SOURCES.length]!
    return {
      source,
      refId: refId(userSeq, j),
      // API-76: tiêu đề theo nguồn; Bài học có thứ tự Lesson; Final Test có đạt/chưa và không cộng sao.
      title: data.activityTitles[source],
      lessonOrder: source === 'lesson' ? ((userSeq + j) % 3) + 1 : null,
      passed: source === 'final_test' ? (userSeq + j) % 2 === 0 : null,
      stars: source === 'final_test' ? 0 : ((userSeq + j) % 5) + 1,
      occurredAt: new Date(nowMs - (j + 1) * DAY - userSeq * 3_600_000).toISOString(),
    }
  })
}

export function seedData(nowMs: number): MockData {
  const out: MockData = { learners: {}, order: [], reports: [], adminIds: [data.admin.userId] }
  const add = (id: string, entry: StoredLearner) => {
    out.learners[id] = entry
    out.order.push(id)
  }

  data.seed.forEach((s) => {
    const id = seedId(s.n)
    const suspended = 'suspend' in s && s.suspend
    add(id, {
      dto: {
        userId: id,
        fullName: s.fullName,
        email: `learner${s.n}@pela.local`,
        avatarUrl: null,
        createdAt: dayAt(nowMs, s.registeredDaysAgo),
        cefrLevel: s.cefrLevel as CefrLevel | null,
        lessonsCompleted: s.lessonsCompleted,
        status: suspended ? 'suspended' : 'active',
        suspendedUntil: suspended ? dayAt(nowMs, -suspended.daysLeft) : null,
        suspendReason: suspended ? suspended.reason : null,
        deletionScheduledAt: null,
      },
      username: s.username,
      stars: s.stars,
      streakDays: s.streakDays,
      activity: activityFor(s.n, s.lessonsCompleted, nowMs),
    })
  })

  const sm = data.sample
  const sampleIds: string[] = []
  let reportSeq = 200
  const pendingReports: StoredReport[] = []
  const slug = (v: string) => normalizeVi(v).replace(/[^a-z0-9]+/g, '')
  for (let i = 0; i < sm.count; i++) {
    const id = sampleId(i + 1)
    sampleIds.push(id)
    // Khoảng một nửa số dòng mẫu (chỉ số chẵn) có hoạt động, Sao, streak và report; nửa còn lại là tài khoản mới, chưa học.
    const hasData = i % 2 === 0
    const level = sm.levels[i % sm.levels.length] ?? null
    const lessons = level === null || !hasData ? 0 : 3 + ((i * 7) % 28)
    const permanent = sm.permanentIndexes.includes(i)
    const pendingDeletion = sm.pendingDeletionIndexes.includes(i)
    const timedSuspend = !permanent && !pendingDeletion && i % sm.suspendedEvery === 4
    const status = pendingDeletion ? 'pending_deletion' : permanent || timedSuspend ? 'suspended' : 'active'
    const last = sm.lastNames[i % sm.lastNames.length]!
    const middle = sm.middleNames[(i * 5 + (i % 3)) % sm.middleNames.length]!
    const first = sm.firstNames[(i * 7 + 1) % sm.firstNames.length]!
    add(id, {
      dto: {
        userId: id,
        fullName: `${last} ${middle} ${first}`,
        email: `${slug(first)}.${slug(last)}@example.com`,
        avatarUrl: null,
        createdAt: dayAt(nowMs, sm.registeredDaysAgo[i % sm.registeredDaysAgo.length]!),
        cefrLevel: level as CefrLevel | null,
        lessonsCompleted: lessons,
        status,
        suspendedUntil: timedSuspend ? dayAt(nowMs, -sm.suspendDaysLeft[i % sm.suspendDaysLeft.length]!) : null,
        suspendReason: permanent || timedSuspend ? sm.suspendReasons[i % sm.suspendReasons.length]! : null,
        deletionScheduledAt: pendingDeletion ? dayAt(nowMs, -(data.deletionGraceDays - ((i % 5) + 1))) : null,
      },
      username: `${slug(first)}_${slug(last)}`,
      stars: hasData ? lessons * 4 + (i % 7) : 0,
      streakDays: hasData && status === 'active' ? 1 + (i % 12) : 0,
      activity: hasData ? activityFor(100 + i, lessons, nowMs) : [],
    })
    if (hasData && i !== sm.manyReports.targetIndex) {
      // Một report về người này (người gửi là dòng mẫu khác) và một report do người này gửi.
      const at = dayAt(nowMs, 1 + (i % 20), '12:00')
      pendingReports.push({ reportId: reportId(reportSeq++), reporterId: sampleId(((i + 2) % sm.count) + 1), targetId: id, reason: REASONS[i % REASONS.length]!, status: STATUSES[i % STATUSES.length]!, createdAt: at })
      pendingReports.push({ reportId: reportId(reportSeq++), reporterId: id, targetId: sampleId(((i + 6) % sm.count === sm.manyReports.targetIndex ? i + 7 : i + 6) % sm.count + 1), reason: REASONS[(i + 1) % REASONS.length]!, status: STATUSES[(i + 1) % STATUSES.length]!, createdAt: at })
    }
  }

  data.seedReports.forEach((r) => {
    out.reports.push({ reportId: reportId(r.k), reporterId: seedId(r.reporter), targetId: seedId(r.target), reason: r.reason as ReportReasonDto, status: r.status as StoredReport['status'], createdAt: dayAt(nowMs, r.daysAgo, '12:00') })
  })
  out.reports.push(...pendingReports)
  // Một tài khoản bị nhiều report để thử giới hạn "10 report gần nhất kèm tổng số" (API-42).
  const target = sampleIds[sm.manyReports.targetIndex]!
  for (let k = 0; k < sm.manyReports.count; k++) {
    const reporter = sampleIds[(sm.manyReports.targetIndex + 5 + k) % sm.count]!
    out.reports.push({
      reportId: reportId(100 + k),
      reporterId: reporter,
      targetId: target,
      reason: REASONS[k % REASONS.length]!,
      status: k < 2 ? 'open' : k % 2 === 0 ? 'dismissed' : 'actioned',
      createdAt: dayAt(nowMs, 3 + k, '12:00'),
    })
  }
  return out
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
