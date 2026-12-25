import { APP_CATEGORIES, APP_SOURCES, REPORT_REASONS, type AppCategory, type AppReport, type AppReportPage, type AppSource, type ReportPerson, type ReportReason, type TargetAccount, type TargetStatus, type UserReport, type UserReportPage } from '../application/types'
import type { AppReportDto, AppReportListDto, BanResultDto, LearnerDetailDto, ReportPartyDto, UserReportDto, UserReportListDto } from './reportsDtos'

const pick = <T extends string>(list: readonly T[], v: string | null | undefined, fallback: T): T => ((list as readonly string[]).includes(v ?? '') ? (v as T) : fallback)
const TARGET_STATUSES: readonly TargetStatus[] = ['active', 'suspended', 'pending_deletion', 'deleted']

/** `ReportParty.status` null hoặc lạ: tài khoản đã xóa hẳn khi không còn tên, ngược lại xem như đang hoạt động. */
const toTargetStatus = (p: ReportPartyDto): TargetStatus => pick(TARGET_STATUSES, p.status, p.fullName == null ? 'deleted' : 'active')
const toPerson = (p: ReportPartyDto): ReportPerson => ({ userId: p.userId, fullName: p.fullName ?? null, avatarUrl: p.avatarUrl ?? null })

/** `AdminUserReport` → domain: người bị report là `reported` (domain gọi `target`); giá trị giữ nguyên như server trả. */
export function toUserReport(dto: UserReportDto): UserReport {
  const status = toTargetStatus(dto.reported)
  return {
    reportId: dto.reportId,
    createdAt: dto.createdAt,
    reason: pick<ReportReason>(REPORT_REASONS, dto.reason, 'other'),
    note: dto.note ?? null,
    status: dto.status,
    reporter: toPerson(dto.reporter),
    target: {
      ...toPerson(dto.reported),
      username: dto.reported.username ?? null,
      status,
      // API-74: server thật chưa trả ngày hết hạn → undefined (không phải "vĩnh viễn").
      suspendedUntil: status === 'suspended' ? dto.reported.suspendedUntil : null,
    },
    openReportsAboutTarget: dto.openReportsAboutReported,
    action: dto.action === 'ban_temporary' || dto.action === 'ban_permanent' ? dto.action : null,
    banDays: dto.banDays ?? null,
    resolvedAt: dto.resolvedAt ?? null,
  }
}

export const toUserReportPage = (dto: UserReportListDto): UserReportPage => ({ items: dto.items.map(toUserReport), total: dto.total, counts: dto.counts ? { ...dto.counts } : null })

export const toBanResult = (dto: BanResultDto) => ({ suspendedUntil: dto.user.suspendedUntil ?? null, closedReports: dto.closedReportIds.length })

export const toTargetAccount = (dto: LearnerDetailDto): TargetAccount => ({
  status: pick(TARGET_STATUSES, dto.user.status, 'active'),
  suspendedUntil: dto.user.suspendedUntil ?? null,
  reportsAbout: { total: dto.reportsAbout.total, items: dto.reportsAbout.items.map(toUserReport) },
})

const text = (v: unknown): string => (typeof v === 'string' ? v : '')

export function toAppReport(dto: AppReportDto): AppReport {
  const c = dto.context ?? {}
  return {
    reportId: dto.reportId,
    createdAt: dto.createdAt,
    category: pick<AppCategory>(APP_CATEGORIES, dto.category, 'other'),
    source: pick<AppSource>(APP_SOURCES, dto.source, 'settings'),
    message: dto.message,
    status: dto.status,
    context: { screen: text(c.screen), appVersion: text(c.appVersion), platform: text(c.platform), device: text(c.device), os: text(c.os) },
    reporter: dto.reporter ? toPerson(dto.reporter) : null,
    related: dto.related ? { kind: dto.related.type, id: dto.related.id, title: dto.related.title ?? null } : null,
    screenshot: dto.screenshot ? { url: dto.screenshot.url } : null,
    resolutionNote: dto.resolutionNote ?? null,
    resolvedAt: dto.resolvedAt ?? null,
  }
}

export const toAppReportPage = (dto: AppReportListDto): AppReportPage => ({ items: dto.items.map(toAppReport), total: dto.total, counts: dto.counts ? { ...dto.counts } : null })
