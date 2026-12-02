import type { Learner } from './types'

/**
 * Thao tác hợp lệ theo trạng thái (UC-16, BR-33). Dùng chung cho menu dòng, thanh hàng loạt và use case, để giao diện và
 * phần lọc id trước khi gọi server luôn cùng một luật.
 * - Chờ xóa chỉ xem: không đình chỉ, không gỡ, không xóa lại.
 * - Đình chỉ chỉ áp cho tài khoản đang hoạt động (không rút ngắn một đình chỉ vĩnh viễn).
 */
export const canSuspend = (l: Pick<Learner, 'status'>) => l.status === 'active'
export const canUnsuspend = (l: Pick<Learner, 'status'>) => l.status === 'suspended'
export const canDelete = (l: Pick<Learner, 'status'>) => l.status === 'active' || l.status === 'suspended'
/** Dòng có ít nhất một thao tác (dòng Chờ xóa không có menu thao tác). */
export const hasActions = (l: Pick<Learner, 'status'>) => canSuspend(l) || canUnsuspend(l) || canDelete(l)

/** Tách tập đã chọn thành phần hợp lệ và phần bị bỏ qua, giữ thứ tự. */
export function partition<T extends Pick<Learner, 'status'>>(targets: readonly T[], allowed: (l: T) => boolean): { eligible: T[]; skipped: T[] } {
  const eligible: T[] = []
  const skipped: T[] = []
  for (const t of targets) (allowed(t) ? eligible : skipped).push(t)
  return { eligible, skipped }
}

/**
 * Ô "Nhập email {email} để xác nhận" của hộp Xóa (BR-33, ADMIN-FLOW-4): khớp khi bằng email của tài khoản, bỏ khoảng trắng hai
 * đầu và không phân biệt hoa thường (email không phân biệt hoa thường). Chỉ kiểm ở client; không gửi lên server.
 */
export const matchesEmail = (input: string, email: string): boolean => input.trim().toLowerCase() === email.trim().toLowerCase() && email.trim() !== ''
