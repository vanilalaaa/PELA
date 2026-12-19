import type { Learner, LearnerDetail, LearnerPage, LearnerReport, LearnerReports } from '../application/types'
import type { AdminUserDetailDto, AdminUserListDto, AdminUserListItemDto, LearnerReportBriefDto } from './pendingContracts'

/** DTO → domain: chỉ đổi tên trường; mọi giá trị giữ nguyên như server trả (kể cả `status`, không suy từ ngày). */
export function toLearner(dto: AdminUserListItemDto): Learner {
  return {
    userId: dto.userId,
    fullName: dto.fullName,
    email: dto.email,
    avatarUrl: dto.avatarUrl ?? null,
    registeredAt: dto.createdAt,
    cefrLevel: dto.cefrLevel ?? null,
    lessonsCompleted: dto.lessonsCompleted,
    status: dto.status,
    suspendedUntil: dto.suspendedUntil ?? null,
    suspendReason: dto.suspendReason ?? null,
    deletionScheduledAt: dto.deletionScheduledAt ?? null,
  }
}

export function toLearnerPage(dto: AdminUserListDto): LearnerPage {
  return { items: dto.items.map(toLearner), total: dto.total, deletionGraceDays: dto.deletionGraceDays }
}

const toReport = (dto: LearnerReportBriefDto): LearnerReport => ({ reportId: dto.reportId, reason: dto.reason, status: dto.status, createdAt: dto.createdAt })
const toReports = (block: { total: number; items: LearnerReportBriefDto[] }): LearnerReports => ({ total: block.total, items: block.items.map(toReport) })

export function toLearnerDetail(dto: AdminUserDetailDto): LearnerDetail {
  return {
    ...toLearner(dto),
    username: dto.username ?? null,
    nativeLanguage: dto.nativeLanguage ?? null,
    deletionGraceDays: dto.deletionGraceDays,
    progress: { ...dto.progress },
    activity: dto.activity.map((a) => ({ ...a })),
    reportsAbout: { ...toReports(dto.reportsAbout), openCount: dto.reportsAbout.openCount },
    reportsBy: toReports(dto.reportsBy),
  }
}
