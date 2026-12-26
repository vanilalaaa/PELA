import type { AppReport, ReportTarget, UserReport } from './types'

/**
 * Luật thao tác theo trạng thái, một chỗ cho dòng, drawer và thanh hàng loạt (UC-29, ADMIN-FLOW-6).
 * - Đình chỉ chỉ khi report còn mở và người bị report đang hoạt động: đang bị đình chỉ thì không đình chỉ chồng,
 *   đang chờ xóa hoặc đã xóa thì không đình chỉ.
 * - Bỏ qua khi report còn mở (kể cả người bị report đang bị đình chỉ hoặc chờ xóa).
 * - Xem tài khoản khi tài khoản còn tồn tại (trang chi tiết chỉ-xem với tài khoản chờ xóa).
 */
export const isOpenReport = (r: UserReport) => r.status === 'open'
export const canBanReport = (r: UserReport) => isOpenReport(r) && r.target.status === 'active'
export const canIgnoreReport = (r: UserReport) => isOpenReport(r)
export const canViewTargetAccount = (r: UserReport) => r.target.status !== 'deleted'
export const canViewReporterAccount = (r: AppReport | UserReport) => r.reporter !== null

export const isOpenAppReport = (r: AppReport) => r.status === 'open'

/** Đường dẫn Question Bank của câu hỏi hoặc clip liên quan; `null` khi loại đó chưa có trang (ẩn nút). */
export function relatedItemPath(related: AppReport['related']): string | null {
  if (!related) return null
  // Chỉ bài nghe có trang mở theo id; `question` (một câu trong bài nghe hoặc đề) chưa biết mở trang nào nên ẩn nút.
  if (related.kind === 'clip') return `/question-bank/listening/${related.id}`
  return null
}

/**
 * Người bị report đang bị đình chỉ mà report không kèm ngày hết hạn (server chưa có API-74): drawer hỏi chi tiết tài khoản để
 * biết "đến ngày nào" hay "vĩnh viễn".
 */
/**
 * Cột "Màn hình / phiên bản" của bảng báo lỗi (GAP-128): "Luyện nghe · v1.4.2" từ `context`; thiếu phần nào thì bỏ phần đó,
 * thiếu cả hai thì null (bảng ghi gạch ngang).
 */
export function screenAndVersion(context: { screen: string; appVersion: string }): { screen: string | null; version: string | null } | null {
  const screen = context.screen.trim() || null
  const version = context.appVersion.trim() || null
  return screen || version ? { screen, version } : null
}

/** Dòng "Phiên bản ứng dụng" ở drawer báo lỗi: "0.1.0 (android)"; thiếu nền tảng thì bỏ ngoặc; thiếu cả hai → null (hiện "Không rõ"). */
export function appVersionText(context: { appVersion: string; platform: string }): string | null {
  const version = context.appVersion.trim()
  const platform = context.platform.trim()
  if (!version) return platform ? `(${platform})` : null
  return platform ? `${version} (${platform})` : version
}

/** Số dòng lịch sử report hiện sẵn trong drawer; còn lại mở bằng "Xem thêm n report" (Figma 986:78507). */
export const HISTORY_COLLAPSED = 3

/**
 * "Lịch sử report của người này (n)" ở drawer (GAP-127): `items` là tối đa 10 report gần nhất server trả, `total` là tổng.
 * Thu gọn thì hiện `HISTORY_COLLAPSED` dòng đầu; `onAccount` = còn report cũ hơn chỉ xem được ở trang tài khoản.
 */
export function reportHistoryView<T>(items: readonly T[], total: number, expanded: boolean): { shown: T[]; hidden: number; onAccount: boolean } {
  const shown = expanded ? [...items] : items.slice(0, HISTORY_COLLAPSED)
  return { shown, hidden: items.length - shown.length, onAccount: expanded && total > items.length }
}

export const needsTargetLookup = (target: Pick<ReportTarget, 'status' | 'suspendedUntil'>): boolean => target.status === 'suspended' && target.suspendedUntil === undefined
