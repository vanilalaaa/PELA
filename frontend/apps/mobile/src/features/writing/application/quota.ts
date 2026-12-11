import type { WritingPromptList } from './types';

/** Lượt chấm AI còn lại hôm nay (BR-29); `limit` null khi server không trả hạn mức. */
export interface GradingQuota {
  left: number;
  limit: number | null;
}

/**
 * Số lượt mới nhất đã biết. Trường tạm API-54 nằm trên từng đề nên danh sách rỗng (hoặc server chưa trả) không mang số:
 * giữ số cũ thay vì ẩn đi.
 */
export function nextQuota(prev: GradingQuota | null, list: Pick<WritingPromptList, 'gradingsLeft' | 'dailyLimit'>): GradingQuota | null {
  if (list.gradingsLeft == null) return prev;
  return { left: list.gradingsLeft, limit: list.dailyLimit ?? prev?.limit ?? null };
}
