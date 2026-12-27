/** Thời gian giữ tô sáng dòng khi mở Nhật ký từ Dashboard: Figma 1002:88599, tương tác AFTER_DELAY 4 giây rồi về khung thường. */
export const HIGHLIGHT_MS = 4000

/** Tham số URL chứa `logId` cần tô sáng. */
export const HIGHLIGHT_PARAM = 'highlight'

/**
 * Kết quả tìm dòng cần tô sáng trên trang đã tải: `found` (tô sáng), `missing` (báo không thấy trên trang hiện tại),
 * `waiting` (chưa có dữ liệu của URL hiện tại).
 */
export function highlightOutcome(logId: string | null, rows: readonly { logId: string }[] | null): 'none' | 'waiting' | 'found' | 'missing' {
  if (!logId) return 'none'
  if (rows === null) return 'waiting'
  return rows.some((r) => r.logId === logId) ? 'found' : 'missing'
}
