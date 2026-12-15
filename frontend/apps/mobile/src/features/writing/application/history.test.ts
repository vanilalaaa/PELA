import { describe, expect, it } from 'vitest';
import { hasMoreHistory, mergeHistoryPage, submissionTarget, type HistoryItem } from './history';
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
