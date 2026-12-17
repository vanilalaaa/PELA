import type { WritingDraft } from './drafts';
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

/**
 * Nhãn "Chờ lượt chấm" trên thẻ nháp đã giữ vì hết lượt (BR-29): chỉ hiện khi chưa biết còn lượt. Đã có lượt trở lại
 * (số lượt còn lại > 0) thì ẩn, người học nộp lại được ngay.
 */
export const showQuotaHeld = (draft: Pick<WritingDraft, 'status'>, quota: GradingQuota | null): boolean =>
  draft.status === 'quotaHeld' && !(quota && quota.left > 0);
