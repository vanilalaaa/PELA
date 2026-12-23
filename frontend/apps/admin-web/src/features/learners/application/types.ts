import type { Schemas, operations } from '@pela/api-contract'
import { sortFields, type SortDir } from '@/core/application/sortContract'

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

/**
 * Trường sắp xếp `GET /admin/users` (openapi listLearners): tham số `sort` chỉ khai `string` kèm pattern, danh sách trường nằm ở mô
 * tả ("trường ∈ fullName, email, createdAt, cefrLevel, status"; trường khác → 422) nên chưa sinh được kiểu; API-78 đề nghị đổi
 * thành enum. Tới lúc đó giới hạn bằng khóa của `AdminUserRow` để không gõ nhầm tên trường. Không có `lessonsCompleted`.
 */
type UserRowKey<K extends keyof Schemas['AdminUserRow']> = K
export type LearnerSortField = UserRowKey<'fullName' | 'email' | 'createdAt' | 'cefrLevel' | 'status'>
export const LEARNER_SORT_FIELDS = sortFields<LearnerSortField>({ fullName: true, email: true, createdAt: true, cefrLevel: true, status: true })

export interface LearnerListQuery {
  q: string
  status: LearnerStatus | null
  cefrLevel: CefrLevel | null
  /** yyyy-mm-dd (giờ Việt Nam), bao trọn ngày cuối; repository đổi sang tham số API. */
  from: string | null
  to: string | null
  sort: { field: string; dir: SortDir } | null
  page: number
  pageSize: number
}

export interface LearnerPage {
  items: Learner[]
  total: number
  /** Số ngày chờ xóa vĩnh viễn (BR-33, DI-3); null khi server chưa trả (API-73): hộp Xóa dùng câu không có số ngày. */
  deletionGraceDays: number | null
}

/** Nguồn của một hoạt động học (`star_event.source`, openapi). */
type ApiActivitySource = NonNullable<operations['getLearner']['responses'][200]['content']['application/json']['activity'][number]['source']>
/** Nguồn của enum openapi (API-76); `Record` buộc khai đủ, openapi thêm nguồn thì báo lỗi biên dịch tới khi có nhãn. */
const SOURCE_SET: Record<ApiActivitySource, true> = { lesson: true, daily: true, weekly: true, writing: true, listening: true, final_test: true }
export const ACTIVITY_SOURCES = Object.keys(SOURCE_SET) as ApiActivitySource[]
/** `other`: nguồn server trả mà bản này chưa biết; hiện nhãn chung trung tính. */
export type ActivitySource = ApiActivitySource | 'other'

export interface LearnerActivity {
  /** Khóa ổn định cho danh sách (server không có id riêng). */
  key: string
  source: ActivitySource
  /** Bài học, Final Test: tên Topic; bài nghe; đề Writing. null khi server không trả: chỉ ghi nhãn theo nguồn. */
  title: string | null
  /** Chỉ Bài học: thứ tự Lesson trong Topic. */
  lessonOrder: number | null
  /** Chỉ Final Test: đạt hay không (Final Test không cộng sao). */
  passed: boolean | null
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
  /** Như `LearnerPage.deletionGraceDays` (API-73). */
  deletionGraceDays: number | null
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

/** Lý do server bỏ qua một tài khoản khi đình chỉ / gỡ đình chỉ hàng loạt (openapi `skipped[].reason`). */
export type SkipReason = 'not_found' | 'target_is_admin' | 'already_suspended' | 'pending_deletion' | 'not_suspended'

export interface BulkResult {
  /** Số tài khoản đã xử lý. */
  succeeded: number
  /** Thời hạn đình chỉ của tài khoản đầu tiên đã xử lý (cùng một lệnh nên như nhau); null = vĩnh viễn hoặc không có. */
  suspendedUntil: string | null
  skipped: { userId: string; reason: SkipReason }[]
}

export interface DeleteResult {
  /** null khi server không trả (không xảy ra với `pending_deletion`, nhưng openapi để tùy chọn). */
  deletionScheduledAt: string | null
}
