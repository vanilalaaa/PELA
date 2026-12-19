import type { AppReport, AppReportPage, UserReport, UserReportPage } from '../application/types'
import type { AppReportDto, AppReportListDto, UserReportDto, UserReportListDto } from './pendingContracts'

/** DTO → domain: đổi tên và gán mặc định null; giá trị giữ nguyên như server trả (kể cả `target.status`). */
export function toUserReport(dto: UserReportDto): UserReport {
  return {
    reportId: dto.reportId,
    createdAt: dto.createdAt,
    reason: dto.reason,
    note: dto.note ?? null,
    status: dto.status,
    reporter: { userId: dto.reporter.userId, fullName: dto.reporter.fullName ?? null, avatarUrl: dto.reporter.avatarUrl ?? null },
    target: {
      userId: dto.target.userId,
      fullName: dto.target.fullName ?? null,
      avatarUrl: dto.target.avatarUrl ?? null,
      username: dto.target.username ?? null,
      status: dto.target.status,
      suspendedUntil: dto.target.suspendedUntil ?? null,
    },
    openReportsAboutTarget: dto.openReportsAboutTarget,
    action: dto.action ?? null,
    banDays: dto.banDays ?? null,
    resolvedAt: dto.resolvedAt ?? null,
  }
}

export const toUserReportPage = (dto: UserReportListDto): UserReportPage => ({ items: dto.items.map(toUserReport), total: dto.total, counts: { ...dto.counts } })

export function toAppReport(dto: AppReportDto): AppReport {
  return {
    reportId: dto.reportId,
    createdAt: dto.createdAt,
    category: dto.category,
    source: dto.source,
    message: dto.message,
    status: dto.status,
    context: { ...dto.context },
    reporter: dto.reporter ? { userId: dto.reporter.userId, fullName: dto.reporter.fullName ?? null, avatarUrl: dto.reporter.avatarUrl ?? null } : null,
    related: dto.related ? { kind: dto.related.kind, id: dto.related.id, title: dto.related.title ?? null } : null,
    screenshot: dto.screenshot ? { ...dto.screenshot } : null,
    screenshotRemoved: dto.screenshotRemoved,
    resolutionNote: dto.resolutionNote ?? null,
    resolvedAt: dto.resolvedAt ?? null,
  }
}

export const toAppReportPage = (dto: AppReportListDto): AppReportPage => ({ items: dto.items.map(toAppReport), total: dto.total, counts: { ...dto.counts } })
