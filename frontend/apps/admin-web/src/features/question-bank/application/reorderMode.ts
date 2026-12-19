/** Số bài nghe tối đa của một nhóm để kéo thả ở danh sách (cả nhóm phải hiện cùng lúc vì server nhận thứ tự đầy đủ, API-26). */
export const REORDER_MAX = 50

export type ReorderHint = 'needTopicLevel' | 'needPublished' | 'needNoSearch' | 'tooMany'

export type ReorderMode = { enabled: true } | { enabled: false; hint: ReorderHint }

/**
 * Kéo thả thứ tự chỉ bật khi: lọc đúng 1 topic + 1 level, trạng thái Đang dùng, không có từ khóa tìm kiếm và tổng ≤ 50.
 * Thiếu điều kiện nào trả đúng gợi ý của điều kiện đó (theo thứ tự này); không tắt im lặng.
 */
export function reorderMode(f: { topic: string | null; cefrLevel: string | null; status: string | null; q: string }, total: number): ReorderMode {
  if (!f.topic || !f.cefrLevel) return { enabled: false, hint: 'needTopicLevel' }
  if (f.status !== 'published') return { enabled: false, hint: 'needPublished' }
  if (f.q.trim() !== '') return { enabled: false, hint: 'needNoSearch' }
  if (total > REORDER_MAX) return { enabled: false, hint: 'tooMany' }
  return { enabled: true }
}

/** Đã đủ điều kiện lọc để tải cả nhóm theo thứ tự (chưa biết tổng): dùng để chọn truy vấn. */
export const isOrderableFilter = (f: { topic: string | null; cefrLevel: string | null; status: string | null; q: string }) =>
  !!f.topic && !!f.cefrLevel && f.status === 'published' && f.q.trim() === ''
