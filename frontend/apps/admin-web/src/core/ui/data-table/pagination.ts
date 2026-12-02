export const PAGE_SIZES = [20, 50] as const
export type PageSize = (typeof PAGE_SIZES)[number]
export const DEFAULT_PAGE_SIZE: PageSize = 20

export const lastPageOf = (total: number, pageSize: number) => Math.max(1, Math.ceil(total / pageSize))

/** Đưa trang về khoảng hợp lệ [1, trang cuối] (dữ liệu đổi làm trang hiện tại vượt tổng). */
export const clampPage = (page: number, total: number, pageSize: number) => Math.min(Math.max(1, page), lastPageOf(total, pageSize))

/** "Hiển thị {from}–{to} trên {total}": total = 0 thì from = to = 0. */
export function displayRange(page: number, pageSize: number, total: number): { from: number; to: number } {
  if (total <= 0) return { from: 0, to: 0 }
  const from = (page - 1) * pageSize + 1
  return { from, to: Math.min(total, page * pageSize) }
}

export type PageItem = number | 'gap-start' | 'gap-end'

/**
 * Số trang rút gọn, tối đa 7 ô: 1 … 4 5 6 … 13. Trang đầu và cuối luôn hiện; quanh trang hiện tại 1 trang mỗi bên;
 * không rút gọn khi ≤ 7 trang.
 */
export function pageItems(page: number, last: number): PageItem[] {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1)
  if (page <= 4) return [1, 2, 3, 4, 5, 'gap-end', last]
  if (page >= last - 3) return [1, 'gap-start', last - 4, last - 3, last - 2, last - 1, last]
  return [1, 'gap-start', page - 1, page, page + 1, 'gap-end', last]
}
