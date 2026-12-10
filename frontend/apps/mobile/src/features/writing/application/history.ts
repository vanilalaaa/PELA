import type { WritingHistory } from './types';

export interface TrendBar {
  submissionId: string;
  score: number;
  /** Chiều cao cột theo tỉ lệ 0–1 (điểm / 100). */
  ratio: number;
}

/** Cột của biểu đồ xu hướng điểm: `limit` bài chấm gần nhất, cũ → mới (scoreTrend đã cũ → mới). */
export function trendBars(scoreTrend: WritingHistory['scoreTrend'], limit: number): TrendBar[] {
  return scoreTrend.slice(-limit).map((p) => ({
    submissionId: p.submissionId,
    score: p.score,
    ratio: Math.min(1, Math.max(0, p.score / 100)),
  }));
}

/** Tối đa 3 loại lỗi gặp nhiều nhất (openapi: server đã chọn; client chỉ cắt cho chắc). */
export function topIssues(topIssueCategories: WritingHistory['topIssueCategories'], max = 3) {
  return [...topIssueCategories].sort((a, b) => b.count - a.count).slice(0, max);
}
