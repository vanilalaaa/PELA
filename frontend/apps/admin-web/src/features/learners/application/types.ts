export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
export type CefrLevel = (typeof CEFR_LEVELS)[number]

/** `users.status` của người học trong danh sách Admin (`unverified` không xuất hiện: API-41). */
export const LEARNER_STATUSES = ['active', 'suspended', 'pending_deletion'] as const
export type LearnerStatus = (typeof LEARNER_STATUSES)[number]

export interface Learner {
  userId: string
  fullName: string
  email: string
  avatarUrl: string | null
  registeredAt: string
  cefrLevel: CefrLevel | null
  lessonsCompleted: number
  /** Đúng giá trị server trả; không suy từ `suspendedUntil` (UC-16 A2: hết hạn thì server tự gỡ). */
  status: LearnerStatus
  /** Chỉ khi `suspended`; null = vĩnh viễn. */
  suspendedUntil: string | null
  suspendReason: string | null
  /** Chỉ khi `pending_deletion`: ngày xóa vĩnh viễn (BR-33). */
  deletionScheduledAt: string | null
}

export const LEARNER_SORT_FIELDS = ['fullName', 'email', 'createdAt', 'cefrLevel', 'lessonsCompleted', 'status'] as const
export type LearnerSortField = (typeof LEARNER_SORT_FIELDS)[number]

export interface LearnerListQuery {
  q: string
  status: LearnerStatus | null
  cefrLevel: CefrLevel | null
  /** yyyy-mm-dd (giờ Việt Nam), bao trọn ngày cuối; repository đổi sang tham số API. */
  from: string | null
  to: string | null
  sort: { field: string; dir: 'asc' | 'desc' } | null
  page: number
  pageSize: number
}

export interface LearnerPage {
  items: Learner[]
  total: number
  /** Số ngày chờ xóa vĩnh viễn (BR-33, DI-3) do server trả. */
  deletionGraceDays: number
}

export type LearnerActivityKind = 'lesson_completed' | 'challenge_completed' | 'final_test_passed' | 'final_test_failed' | 'writing_graded' | 'listening_completed'

export interface LearnerActivity {
  activityId: string
  kind: LearnerActivityKind
  title: string
  stars: number
  occurredAt: string
}

export type ReportReason = 'spam' | 'offensive_name' | 'impersonation' | 'inappropriate_avatar' | 'other'
export type ReportStatus = 'open' | 'actioned' | 'dismissed'

export interface LearnerReport {
  reportId: string
  reason: ReportReason
  status: ReportStatus
  createdAt: string
}

export interface LearnerReports {
  /** Tổng số report; `items` chỉ có tối đa 10 report gần nhất. */
  total: number
  items: LearnerReport[]
}

export interface LearnerDetail extends Learner {
  username: string | null
  nativeLanguage: string | null
  deletionGraceDays: number
  progress: { stars: number; streakDays: number; lessonsCompleted: number }
  activity: LearnerActivity[]
  /** Report **về** người này. */
  reportsAbout: LearnerReports & { openCount: number }
  /** Report **do** người này gửi. */
  reportsBy: LearnerReports
}

/** `days = null` là vĩnh viễn. `reason` đã trim, 1–255 ký tự. */
export interface SuspendSpec {
  days: number | null
  reason: string
}

export interface SuspendResult {
  suspended: number
  suspendedUntil: string | null
}

export interface UnsuspendResult {
  unsuspended: number
}

export interface DeleteResult {
  deletionScheduledAt: string
}
