import { ACTIVITY_SOURCES, CEFR_LEVELS, LEARNER_STATUSES, type ActivitySource, type BulkResult, type CefrLevel, type Learner, type LearnerDetail, type LearnerPage, type LearnerReport, type LearnerReports, type LearnerStatus, type ReportReason, type SkipReason } from '../application/types'
import type { AdminLearnerRowDto, AdminUserDetailDto, AdminUserListDto, AdminUserReportDto, AdminUserRowDto, LearnerActivityDto, SuspendResultDto, UnsuspendResultDto } from './learnersDtos'

const REASONS: readonly ReportReason[] = ['spam', 'offensive_name', 'impersonation', 'inappropriate_avatar', 'other']

/** `deleted` không xuất hiện ở danh sách Admin; nếu có thì xem như Chờ xóa (chỉ xem, không thao tác). */
const toStatus = (s: AdminUserRowDto['status']): LearnerStatus => ((LEARNER_STATUSES as readonly string[]).includes(s) ? (s as LearnerStatus) : 'pending_deletion')
const toLevel = (l: string | null | undefined): CefrLevel | null => ((CEFR_LEVELS as readonly string[]).includes(l ?? '') ? (l as CefrLevel) : null)
const toReason = (r: string): ReportReason => ((REASONS as readonly string[]).includes(r) ? (r as ReportReason) : 'other')

/** `AdminUserRow` → domain: giữ nguyên giá trị server trả (kể cả `status`, không suy từ ngày). */
function fromUser(u: AdminUserRowDto, lessonsCompleted: number): Learner {
  return {
    userId: u.userId,
    fullName: u.fullName ?? '',
    email: u.email ?? '',
    avatarUrl: u.avatarUrl ?? null,
    registeredAt: u.createdAt,
    cefrLevel: toLevel(u.cefrLevel),
    lessonsCompleted,
    status: toStatus(u.status),
    suspendedUntil: u.suspendedUntil ?? null,
    suspendReason: u.suspendReason ?? null,
    deletionScheduledAt: u.deletionScheduledAt ?? null,
  }
}

export const toLearner = (row: AdminLearnerRowDto): Learner => fromUser(row.user, row.lessonsCompleted)

export function toLearnerPage(dto: AdminUserListDto): LearnerPage {
  return { items: dto.items.map(toLearner), total: dto.total, deletionGraceDays: dto.deletionGraceDays ?? null }
}

const toReport = (dto: AdminUserReportDto): LearnerReport => ({ reportId: dto.reportId, reason: toReason(dto.reason), status: dto.status, createdAt: dto.createdAt })
const toReports = (block: { total: number; items: AdminUserReportDto[] }): LearnerReports => ({ total: block.total, items: block.items.map(toReport) })

const toActivity = (a: LearnerActivityDto, i: number) => ({
  key: `${a.source}-${a.occurredAt}-${i}`,
  // Nguồn lạ (server mới hơn bản này): nhãn chung, không đoán là Bài học.
  source: ((ACTIVITY_SOURCES as readonly string[]).includes(a.source) ? a.source : 'other') as ActivitySource,
  title: a.title?.trim() ? a.title : null,
  lessonOrder: a.lessonOrder ?? null,
  passed: a.passed ?? null,
  stars: a.stars,
  occurredAt: a.occurredAt,
})

export function toLearnerDetail(dto: AdminUserDetailDto): LearnerDetail {
  return {
    ...fromUser(dto.user, dto.lessonsCompleted),
    username: dto.user.username ?? null,
    deletionGraceDays: dto.deletionGraceDays ?? null,
    progress: { stars: dto.starTotal, streakDays: dto.currentStreak, lessonsCompleted: dto.lessonsCompleted },
    activity: dto.activity.map(toActivity),
    reportsAbout: { ...toReports(dto.reportsAbout), openCount: dto.reportsAbout.openCount },
    reportsBy: toReports(dto.reportsBy),
  }
}

/** `{succeeded: AccountStatusChange[], skipped}` → số đã xử lý, thời hạn đình chỉ, các id bị bỏ qua kèm lý do. */
export function toBulkResult(dto: SuspendResultDto | UnsuspendResultDto): BulkResult {
  return {
    succeeded: dto.succeeded.length,
    suspendedUntil: dto.succeeded[0]?.suspendedUntil ?? null,
    skipped: dto.skipped.map((s) => ({ userId: s.userId, reason: s.reason as SkipReason })),
  }
}
