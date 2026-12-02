import { TIME_ZONE } from './timeZone'

/** Ngày dạng yyyy-mm-dd (giá trị của `<input type="date">` và của URL). */
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/

export function isIsoDate(value: string | null | undefined): value is string {
  if (!value) return false
  const m = DATE.exec(value)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(Date.UTC(y, mo - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d
}

const todayParts = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

/** Ngày hôm nay theo giờ Việt Nam, dạng yyyy-mm-dd. */
export function todayVn(now: number = Date.now()): string {
  return todayParts.format(new Date(now))
}

/** Cộng `days` ngày vào yyyy-mm-dd (lịch dương, qua cuối tháng và cuối năm đúng). */
export function addDays(date: string, days: number): string {
  const m = DATE.exec(date)
  if (!m) throw new Error('invalid date')
  const next = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days))
  return next.toISOString().slice(0, 10)
}

export type DateRangeError = 'invalid' | 'order' | 'future'

/** Kiểm tra khoảng ngày của bộ lọc: sai định dạng, từ > đến, hoặc ngày tương lai (theo giờ Việt Nam). Một đầu có thể rỗng. */
export function validateDateRange(from: string | null | undefined, to: string | null | undefined, now: number = Date.now()): DateRangeError | null {
  if ((from && !isIsoDate(from)) || (to && !isIsoDate(to))) return 'invalid'
  if (from && to && from > to) return 'order'
  const today = todayVn(now)
  if ((from && from > today) || (to && to > today)) return 'future'
  return null
}

/**
 * Đổi khoảng ngày của bộ lọc sang tham số API, tính trọn ngày cuối theo Asia/Ho_Chi_Minh (+07:00):
 * `from` = từ 00:00 ngày bắt đầu; `to` = trước 00:00 của ngày hôm sau (loại trừ), nên bao trọn ngày cuối.
 * Đầu rỗng hoặc sai thì để null (không giới hạn).
 */
export function toApiDateRange(from: string | null | undefined, to: string | null | undefined): { from: string | null; to: string | null } {
  return {
    from: isIsoDate(from) ? `${from}T00:00:00+07:00` : null,
    to: isIsoDate(to) ? `${addDays(to, 1)}T00:00:00+07:00` : null,
  }
}
