/**
 * Quy đổi kết quả phiên học sang Star (BR-16, BR-17, BR-36, AS-4, AS-6).
 * Server là trọng tài (BR-23); bản TS chỉ để hiển thị sao tạm tính khi offline.
 * Ngưỡng là cấu hình (MNT-3): truyền vào, không hard-code.
 */

export type SessionKind = 'lesson' | 'listening' | 'daily_challenge' | 'weekly_challenge';

export interface SessionResult {
  kind: SessionKind;
  /** Lesson: số câu đúng ngay lần đầu (không tính flashcard). */
  correctCount: number;
  /** Lesson: tổng số câu hỏi (không tính flashcard). */
  totalCount: number;
}

/**
 * Ngưỡng % tối thiểu cho 1..5 sao, tăng dần (mặc định SRS: 20, 40, 60, 80, 100).
 * Weekly: đúng 100% được thêm 1 sao (tối đa 6).
 */
export type StarBands = readonly [number, number, number, number, number];

/** 0–5 sao/phiên, Weekly Challenge tối đa 6. */
export const MAX_STARS: Record<SessionKind, number> = {
  lesson: 5,
  listening: 5,
  daily_challenge: 5,
  weekly_challenge: 6,
};

/** Tỉ lệ đúng theo % (0–100); tổng 0 → 0. Không làm tròn để không vượt ngưỡng nhầm (79.9% ≠ 80%). */
export function accuracyPercent(correctCount: number, totalCount: number): number {
  if (totalCount <= 0) return 0;
  const c = Math.min(Math.max(correctCount, 0), totalCount);
  return (c / totalCount) * 100;
}

export function starsForSession(result: SessionResult, bands: StarBands): number {
  const pct = accuracyPercent(result.correctCount, result.totalCount);
  let stars = 0;
  for (const min of bands) if (pct >= min) stars += 1;
  if (result.kind === 'weekly_challenge' && result.totalCount > 0 && result.correctCount >= result.totalCount) stars += 1;
  return Math.min(stars, MAX_STARS[result.kind]);
}

/** BR-36: làm lại Lesson/bài nghe chỉ cộng phần tăng so với kết quả tốt nhất. */
export function starsToAward(previousBest: number | null, current: number): number {
  return Math.max(current - (previousBest ?? 0), 0);
}
