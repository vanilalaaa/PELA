import { remainingMs } from '@pela/domain'

/** Thời gian chờ còn lại hiển thị: dưới 1 phút theo giây, từ 1 phút theo phút (làm tròn lên). */
export type LockWait = { unit: 'seconds' | 'minutes'; count: number }

/**
 * Đếm lùi tạm khóa đăng nhập (UC-15 E3) theo giờ server: `until` là `lockedUntil` của server, `offsetMs` là độ lệch
 * server − máy đo từ header Date. Trả null khi đã hết hạn (bật lại nút đăng nhập).
 */
export function lockWait(until: string | null, offsetMs: number, deviceNow: number): LockWait | null {
  if (!until) return null
  const ms = remainingMs(until, offsetMs, deviceNow)
  if (ms <= 0) return null
  const seconds = Math.ceil(ms / 1000)
  return seconds < 60 ? { unit: 'seconds', count: seconds } : { unit: 'minutes', count: Math.ceil(seconds / 60) }
}
