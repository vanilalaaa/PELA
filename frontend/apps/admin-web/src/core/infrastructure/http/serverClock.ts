import type { Middleware } from '@pela/api-contract'
import { clockOffsetMs } from '@pela/domain'

export interface ServerClock {
  /** Độ lệch server − máy (ms) đo từ header `Date` của phản hồi gần nhất; 0 nếu chưa có hoặc header bị ẩn. */
  offsetMs(): number
  /** Middleware đặt vào client để cập nhật độ lệch ở mọi phản hồi. */
  middleware: Middleware
}

/**
 * Đo lệch giờ máy so với server bằng header `Date` (RFC 9110, độ chính xác 1 giây). Khác origin thì trình duyệt chỉ
 * cho đọc header này khi backend khai `Access-Control-Expose-Headers: Date` (xem docs/api-requests.md).
 */
export function createServerClock(now: () => number = Date.now): ServerClock {
  let offset = 0
  return {
    offsetMs: () => offset,
    middleware: {
      onResponse({ response }) {
        const date = response.headers.get('Date')
        if (date) offset = clockOffsetMs(date, now())
        return undefined
      },
    },
  }
}
