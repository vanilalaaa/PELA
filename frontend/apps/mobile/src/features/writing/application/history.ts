import type { WritingError } from './submitErrors';
import type { WritingHistory, WritingHistoryPage } from './types';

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

/** Điểm trung bình (thang 100) các bài đã chấm trong xu hướng do server trả; chưa có bài chấm thì null. */
export function averageScore(scoreTrend: WritingHistory['scoreTrend']): number | null {
  if (scoreTrend.length === 0) return null;
  return scoreTrend.reduce((sum, p) => sum + p.score, 0) / scoreTrend.length;
}

/** Tối đa 3 loại lỗi gặp nhiều nhất (openapi: server đã chọn; client chỉ cắt cho chắc). */
export function topIssues(topIssueCategories: WritingHistory['topIssueCategories'], max = 3) {
  return [...topIssueCategories].sort((a, b) => b.count - a.count).slice(0, max);
}

export type HistoryItem = WritingHistory['items'][number];

/** Lịch sử đã tải (các trang nối lại). `page` là trang cuối đã tải. */
export interface HistoryList {
  items: HistoryItem[];
  scoreTrend: WritingHistory['scoreTrend'];
  topIssueCategories: WritingHistory['topIssueCategories'];
  page: number;
  limit: number;
  total: number;
}

/**
 * Trang 1 (hoặc chưa có gì) thay toàn bộ; trang sau nối vào cuối, bỏ bài đã có (bài nộp mới làm lệch trang).
 * Bỏ bài `draft` (giữ vì hết lượt): chúng hiện ở mục Nháp của Hub. Xu hướng và loại lỗi lấy theo phản hồi mới nhất.
 */
export function mergeHistoryPage(prev: HistoryList | null, next: WritingHistoryPage): HistoryList {
  const fresh = next.items.filter((x) => x.status !== 'draft');
  const base = prev && next.page > 1 ? prev.items : [];
  const seen = new Set(base.map((x) => x.submissionId));
  return {
    items: [...base, ...fresh.filter((x) => !seen.has(x.submissionId))],
    scoreTrend: next.scoreTrend,
    topIssueCategories: next.topIssueCategories,
    page: next.page,
    limit: next.limit,
    total: next.total,
  };
}

/** Còn trang sau không (theo `total` của server, tính cả bài nháp đã lọc). */
export function hasMoreHistory(list: HistoryList): boolean {
  return list.page * list.limit < list.total;
}

/** Mở bài: đã chấm → Kết quả; đang chấm, chờ chấm lại, chấm hỏng → màn Đang chấm (màn này hiện đúng trạng thái). */
export function submissionTarget(item: Pick<HistoryItem, 'status' | 'score'>): 'result' | 'grading' {
  return item.status === 'graded' && item.score != null ? 'result' : 'grading';
}

/** Trạng thái tải của tab Bài đã nộp (ViewModel giữ). */
export type HistoryState = { kind: 'loading' } | { kind: 'ready'; data: HistoryList } | { kind: 'error'; error: WritingError };

/** Tab Bài đã nộp hiện gì: đang tải, lỗi (theo loại), rỗng, hoặc danh sách. */
export type HistoryView =
  | { kind: 'loading' }
  | { kind: 'error'; errorKind: 'offline' | 'network' | 'unknown' }
  | { kind: 'empty' }
  | { kind: 'list'; data: HistoryList };

/**
 * Chọn trạng thái tab Bài đã nộp (FLOW-20). Lỗi lúc chưa có dữ liệu thì hiện khối lỗi (mất mạng có chữ riêng); rỗng khi
 * trang đầu không có bài nào (bài nháp đã lọc) và không còn trang sau.
 */
export function historyView(state: HistoryState, hasMore: boolean): HistoryView {
  if (state.kind === 'loading') return { kind: 'loading' };
  if (state.kind === 'error') {
    const k = state.error.kind;
    return { kind: 'error', errorKind: k === 'offline' || k === 'network' ? k : 'unknown' };
  }
  if (state.data.items.length === 0 && !hasMore) return { kind: 'empty' };
  return { kind: 'list', data: state.data };
}
