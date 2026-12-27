import { formatNumber } from '@/core/format'
import { CEFR_LEVELS, type CefrLevel, type RatingsPage, type SeriesPoint } from './types'

/** Phần trăm thay đổi so với kỳ trước, làm tròn 1 chữ số; kỳ trước 0 hoặc thiếu → null (không chia cho 0). */
export function percentChange(current: number, previous: number | null | undefined): number | null {
  if (previous === null || previous === undefined || previous === 0) return null
  return Math.round(((current - previous) / previous) * 1000) / 10
}

/** Lời chào: bỏ từ đầu (họ) khi họ tên có từ 2 từ trở lên ("Nguyễn Thu Hà" → "Thu Hà"); rỗng → "". */
export function greetingName(fullName: string | null | undefined): string {
  const words = (fullName ?? '').trim().split(/\s+/).filter(Boolean)
  return words.length >= 2 ? words.slice(1).join(' ') : (words[0] ?? '')
}

/** `learnersByLevel` của server (khóa A1..C2 và `unassigned`) → 6 cấp theo thứ tự, thiếu thì 0, và số chưa xếp cấp. */
export function toLevelBars(byLevel: Record<string, number>): { bars: { level: CefrLevel; count: number }[]; unassigned: number } {
  return {
    bars: CEFR_LEVELS.map((level) => ({ level, count: byLevel[level] ?? 0 })),
    unassigned: byLevel.unassigned ?? 0,
  }
}

/** Chuỗi toàn 0 (hoặc rỗng): biểu đồ hiện trạng thái rỗng thay cho trục trống. */
export const isAllZero = (values: readonly number[]): boolean => values.every((v) => v === 0)

/** Ghép chuỗi kỳ này với kỳ trước theo vị trí (cùng độ dài kỳ); kỳ trước thiếu điểm thì null. */
export function pairSeries(current: readonly SeriesPoint[], previous: readonly SeriesPoint[] | null): { period: string; current: number; previous: number | null }[] {
  return current.map((p, i) => ({ period: p.period, current: p.count, previous: previous ? (previous[i]?.count ?? null) : null }))
}

/** Phân bố số sao 5 → 1, kèm tỉ lệ so với mức cao nhất (thanh dài nhất = 100%). */
export function starDistribution(distribution: RatingsPage['summary']['distribution']): { stars: 1 | 2 | 3 | 4 | 5; count: number; share: number }[] {
  const order = [5, 4, 3, 2, 1] as const
  const max = Math.max(0, ...order.map((s) => distribution[s] ?? 0))
  return order.map((stars) => {
    const count = distribution[stars] ?? 0
    return { stars, count, share: max === 0 ? 0 : count / max }
  })
}

/** Số sao đầy của một điểm trung bình (4,2 → 4; 4,6 → 5), dùng cho hàng sao ở thẻ điểm trung bình. */
export const filledStars = (average: number | null): number => (average === null ? 0 : Math.min(5, Math.max(0, Math.round(average))))

/** Phần trăm có dấu theo vi-VN: "+14,3", "−25", "0" (số nguyên không có phần thập phân). */
export function formatSigned(value: number): string {
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatNumber(Math.abs(value), Number.isInteger(value) ? 0 : 1)}`
}

/** Cột Học viên chỉ hiện khi server có trả `reviewer` (trường tùy chọn của openapi, API-72); null vẫn tính là có (tài khoản đã xóa). */
export function hasReviewerField(items: readonly { reviewer: unknown }[]): boolean {
  return items.some((i) => i.reviewer !== undefined)
}
