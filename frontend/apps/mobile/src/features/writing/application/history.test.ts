import { describe, expect, it } from 'vitest';
import { averageScore, hasMoreHistory, historyView, mergeHistoryPage, submissionTarget, type HistoryItem, type HistoryList } from './history';
import type { WritingHistoryPage } from './types';

const item = (id: string, status: HistoryItem['status'] = 'graded', score: number | null = 72): HistoryItem => ({
  submissionId: id,
  status,
  promptSource: 'freeform',
  promptText: null,
  wordCount: 30,
  score,
  starsEarned: score == null ? null : 3,
  submittedAt: '2026-12-11T08:00:00Z',
  gradedAt: score == null ? null : '2026-12-11T08:01:00Z',
});

const page = (n: number, items: HistoryItem[], total: number, limit = 2): WritingHistoryPage => ({
  items,
  scoreTrend: [{ submissionId: `t${n}`, gradedAt: '2026-12-11T08:01:00Z', score: 70 + n }],
  topIssueCategories: [{ category: 'grammar', count: n }],
  page: n,
  limit,
  total,
});

describe('history: nối trang (API-53)', () => {
  it('trang 1 thay toàn bộ, trang sau nối vào cuối; bỏ bài nháp và bài trùng', () => {
    const first = mergeHistoryPage(null, page(1, [item('a'), item('d', 'draft', null)], 5));
    expect(first.items.map((x) => x.submissionId)).toEqual(['a']);
    expect(hasMoreHistory(first)).toBe(true);

    // Có bài nộp mới nên "a" bị đẩy sang trang 2: không lặp lại.
    const second = mergeHistoryPage(first, page(2, [item('a'), item('b', 'pending', null)], 5));
    expect(second.items.map((x) => x.submissionId)).toEqual(['a', 'b']);
    expect(second.scoreTrend).toEqual([{ submissionId: 't2', gradedAt: '2026-12-11T08:01:00Z', score: 72 }]);
    expect(second.topIssueCategories).toEqual([{ category: 'grammar', count: 2 }]);
    expect(hasMoreHistory(second)).toBe(true);

    const third = mergeHistoryPage(second, page(3, [item('c')], 5));
    expect(third.items.map((x) => x.submissionId)).toEqual(['a', 'b', 'c']);
    expect(hasMoreHistory(third)).toBe(false);

    expect(mergeHistoryPage(third, page(1, [item('z')], 1)).items.map((x) => x.submissionId)).toEqual(['z']);
  });

  it('mở bài: đã chấm có điểm → Kết quả; còn lại → Đang chấm', () => {
    expect(submissionTarget(item('a'))).toBe('result');
    expect(submissionTarget(item('a', 'pending', null))).toBe('grading');
    expect(submissionTarget(item('a', 'retry_queued', null))).toBe('grading');
    expect(submissionTarget(item('a', 'failed', null))).toBe('grading');
  });
});

describe('historyView: trạng thái tab Bài đã nộp (rỗng, lỗi, danh sách)', () => {
  const list = (items: HistoryItem[]): HistoryList => ({ items, scoreTrend: [], topIssueCategories: [], page: 1, limit: 20, total: items.length });

  it('rỗng: trang đầu không có bài và không còn trang sau', () => {
    expect(historyView({ kind: 'ready', data: list([]) }, false)).toEqual({ kind: 'empty' });
  });

  it('còn trang sau (vd. trang đầu chỉ có nháp đã lọc) thì không coi là rỗng', () => {
    expect(historyView({ kind: 'ready', data: list([]) }, true).kind).toBe('list');
  });

  it('lỗi: mất mạng, lỗi mạng giữ loại; lỗi khác thành unknown', () => {
    expect(historyView({ kind: 'error', error: { kind: 'offline' } }, false)).toEqual({ kind: 'error', errorKind: 'offline' });
    expect(historyView({ kind: 'error', error: { kind: 'network' } }, false)).toEqual({ kind: 'error', errorKind: 'network' });
    expect(historyView({ kind: 'error', error: { kind: 'unknown' } }, false)).toEqual({ kind: 'error', errorKind: 'unknown' });
    expect(historyView({ kind: 'error', error: { kind: 'levelRequired' } }, false)).toEqual({ kind: 'error', errorKind: 'unknown' });
  });

  it('đang tải và có bài', () => {
    expect(historyView({ kind: 'loading' }, false)).toEqual({ kind: 'loading' });
    const data = list([item('a')]);
    expect(historyView({ kind: 'ready', data }, false)).toEqual({ kind: 'list', data });
  });
});

describe('averageScore: điểm trung bình ở tab Bài đã nộp', () => {
  const point = (submissionId: string, score: number) => ({ submissionId, gradedAt: '2026-12-10T01:00:00Z', score });

  it('trung bình các bài đã chấm (thang 100)', () => {
    expect(averageScore([point('a', 60), point('b', 80), point('c', 70)])).toBe(70);
  });

  it('chưa có bài chấm → null (không hiện điểm trung bình)', () => {
    expect(averageScore([])).toBeNull();
  });
});
