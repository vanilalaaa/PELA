import data from '@pela/fixtures/mock/learners-admin.json'
import { addDays, todayVn } from '@/core/format'
import type { AdminUserListItemDto, LearnerActivityDto, LearnerActivityKindDto, ReportReasonDto } from '../pendingContracts'

/** Kho trong bộ nhớ của server giả Tài khoản người học; có thể lưu vào localStorage để sống qua lần tải lại trang. */

export interface StoredLearner {
  dto: AdminUserListItemDto
  username: string | null
  nativeLanguage: string | null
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

const KEY = 'pela.admin.mock.learners.v1'
const DAY = 86_400_000
const KINDS: LearnerActivityKindDto[] = ['lesson_completed', 'challenge_completed', 'listening_completed', 'writing_graded', 'final_test_passed', 'final_test_failed']
const REASONS: ReportReasonDto[] = ['spam', 'offensive_name', 'impersonation', 'inappropriate_avatar', 'other']

const pad = (n: number) => String(n).padStart(12, '0')
export const seedId = (n: number) => `de5e0000-0000-4000-8000-${pad(n)}`
const sampleId = (n: number) => `5a3d0000-0000-4000-8000-${pad(n)}`
const activityId = (userSeq: number, j: number) => `ac710000-0000-4000-8000-${pad(userSeq * 100 + j)}`
const reportId = (k: number) => `de5e7e00-0000-4000-8000-${pad(k)}`

/** Mốc 08:00 (giờ Việt Nam) của ngày cách hôm nay `daysAgo` ngày; âm = tương lai. */
const dayAt = (nowMs: number, daysAgo: number, time = '08:00') => `${addDays(todayVn(nowMs), -daysAgo)}T${time}:00+07:00`

function activityFor(userSeq: number, lessons: number, nowMs: number): LearnerActivityDto[] {
  if (lessons === 0) return []
  return Array.from({ length: Math.min(6, lessons) }, (_, j) => {
    const kind = KINDS[(userSeq + j) % KINDS.length]!
    return {
      activityId: activityId(userSeq, j),
      kind,
      title: data.activityTitles[kind],
      stars: kind === 'final_test_failed' ? 0 : ((userSeq + j) % 5) + 1,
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
        cefrLevel: s.cefrLevel as AdminUserListItemDto['cefrLevel'],
        lessonsCompleted: s.lessonsCompleted,
        status: suspended ? 'suspended' : 'active',
        suspendedUntil: suspended ? dayAt(nowMs, -suspended.daysLeft) : null,
        suspendReason: suspended ? suspended.reason : null,
        deletionScheduledAt: null,
      },
      username: s.username,
      nativeLanguage: 'vi',
      stars: s.stars,
      streakDays: s.streakDays,
      activity: activityFor(s.n, s.lessonsCompleted, nowMs),
    })
  })

  const sm = data.sample
  const sampleIds: string[] = []
  for (let i = 0; i < sm.count; i++) {
    const id = sampleId(i + 1)
    sampleIds.push(id)
    const level = sm.levels[i % sm.levels.length] ?? null
    const lessons = level === null ? 0 : (i * 7) % 31
    const permanent = sm.permanentIndexes.includes(i)
    const pendingDeletion = sm.pendingDeletionIndexes.includes(i)
    const timedSuspend = !permanent && !pendingDeletion && i % sm.suspendedEvery === 4
    const status = pendingDeletion ? 'pending_deletion' : permanent || timedSuspend ? 'suspended' : 'active'
    add(id, {
      dto: {
        userId: id,
        fullName: `${sm.lastNames[i % sm.lastNames.length]} ${sm.middleNames[(i * 5 + (i % 3)) % sm.middleNames.length]} ${sm.firstNames[(i * 7 + 1) % sm.firstNames.length]}`,
        email: `sample${i + 1}@pela.local`,
        avatarUrl: null,
        createdAt: dayAt(nowMs, sm.registeredDaysAgo[i % sm.registeredDaysAgo.length]!),
        cefrLevel: level as AdminUserListItemDto['cefrLevel'],
        lessonsCompleted: lessons,
        status,
        suspendedUntil: timedSuspend ? dayAt(nowMs, -sm.suspendDaysLeft[i % sm.suspendDaysLeft.length]!) : null,
        suspendReason: permanent || timedSuspend ? sm.suspendReasons[i % sm.suspendReasons.length]! : null,
        deletionScheduledAt: pendingDeletion ? dayAt(nowMs, -(data.deletionGraceDays - ((i % 5) + 1))) : null,
      },
      username: null,
      nativeLanguage: i % 2 === 0 ? 'vi' : 'en',
      stars: lessons * 4 + (i % 7),
      streakDays: status === 'active' ? i % 12 : 0,
      activity: activityFor(100 + i, lessons, nowMs),
    })
  }

  data.seedReports.forEach((r) => {
    out.reports.push({ reportId: reportId(r.k), reporterId: seedId(r.reporter), targetId: seedId(r.target), reason: r.reason as ReportReasonDto, status: r.status as StoredReport['status'], createdAt: dayAt(nowMs, r.daysAgo, '12:00') })
  })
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
