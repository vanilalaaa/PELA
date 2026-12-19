import type { WritingIssue, WritingSubmission } from './types';

/** Một đoạn của bài viết khi tô lỗi: đoạn thường (`issue` = null) hoặc đoạn có lỗi tại đúng vị trí server trả về. */
export interface TextSegment {
  text: string;
  issue: WritingIssue | null;
}

/**
 * Cắt bài viết thành các đoạn theo `startOffset`/`endOffset` của lỗi (Writing.Grade.Validate: server đã định vị lỗi
 * trên bản gốc). Lỗi ngoài phạm vi, rỗng hoặc chồng lên lỗi trước bị bỏ qua (giữ lỗi bắt đầu sớm hơn) để không cắt hỏng chữ.
 */
export function highlightSegments(text: string, issues: readonly WritingIssue[]): TextSegment[] {
  const sorted = [...issues]
    .filter((i) => i.startOffset >= 0 && i.endOffset > i.startOffset && i.endOffset <= text.length)
    .sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset);
  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const issue of sorted) {
    if (issue.startOffset < cursor) continue;
    if (issue.startOffset > cursor) segments.push({ text: text.slice(cursor, issue.startOffset), issue: null });
    segments.push({ text: text.slice(issue.startOffset, issue.endOffset), issue });
    cursor = issue.endOffset;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), issue: null });
  return segments;
}

/** Điểm 0–100 hiển thị trên thang 10, một chữ số thập phân (Writing.Grade.Output: "displayed out of 10"). */
export function scoreOutOfTen(score: number): string {
  return (Math.round(score) / 10).toFixed(1);
}

export type ScoreBand = 'needsWork' | 'fair' | 'good';

/**
 * Mức nhận xét của điểm, suy từ số sao server trả (BR-18), không tự đặt ngưỡng điểm ở client (MNT-3):
 * 0–2 sao = cần cải thiện, 3 sao = khá, 4–5 sao = tốt.
 */
export function scoreBand(starsEarned: number): ScoreBand {
  if (starsEarned >= 4) return 'good';
  if (starsEarned === 3) return 'fair';
  return 'needsWork';
}

export const CRITERIA_KEYS = ['task_achievement', 'coherence', 'vocabulary', 'grammar'] as const;
export type CriterionKey = (typeof CRITERIA_KEYS)[number];

/** Bốn tiêu chí theo thứ tự cố định của SRS (0–25 mỗi tiêu chí); thiếu thì null. */
export function criteriaRows(criteria: WritingSubmission['criteria']): { key: CriterionKey; score: number }[] | null {
  if (!criteria) return null;
  return CRITERIA_KEYS.map((key) => ({ key, score: criteria[key] ?? 0 }));
}

/** Trạng thái chấm kết thúc (không cần hỏi lại server nữa, trừ `retry_queued` sẽ được chấm lại sau). */
export const isSettled = (status: WritingSubmission['status']) => status === 'graded' || status === 'failed' || status === 'retry_queued';

export type GradingStage =
  | { kind: 'graded' }
  /** Chờ chấm lại (UC-23 E1); `nextRetryAt` có thể thiếu. */
  | { kind: 'retryQueued'; nextRetryAt: string | null }
  /** Hết số lần thử; không trừ lượt (A.14). */
  | { kind: 'failed' }
  /** Vẫn đang chấm sau thời gian chờ của màn. */
  | { kind: 'slow' }
  | { kind: 'pending' };

/** Trạng thái màn 40b từ bài nộp; `timedOut` = đã hỏi đủ thời gian chờ mà vẫn pending. */
export function gradingStage(sub: Pick<WritingSubmission, 'status' | 'nextRetryAt'>, timedOut: boolean): GradingStage {
  switch (sub.status) {
    case 'graded':
      return { kind: 'graded' };
    case 'retry_queued':
      return { kind: 'retryQueued', nextRetryAt: sub.nextRetryAt ?? null };
    case 'failed':
      return { kind: 'failed' };
    default:
      return timedOut ? { kind: 'slow' } : { kind: 'pending' };
  }
}
