import type { AppReport, UserReport } from './types'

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
  if (related.kind === 'listening_clip') return `/question-bank/listening/${related.id}`
  return null
}
