import { describe, expect, it, vi } from 'vitest';
import { checkWordCount, choiceFromBankPrompt, DEFAULT_WORD_RANGE, wordRangeOf } from './compose';
import { criteriaRows, highlightSegments, scoreBand, scoreOutOfTen } from './feedback';
import { topIssues, trendBars } from './history';
import { toWritingError } from './submitErrors';
import type { WritingIssue, WritingSubmission } from './types';
import { buildSubmitInput, createWritingUseCases } from './writingUseCases';
import type { WritingRepository } from './WritingRepository';

const issue = (startOffset: number, endOffset: number, over: Partial<WritingIssue> = {}): WritingIssue => ({
  issueId: `i-${startOffset}`,
  sentenceIndex: 0,
  startOffset,
  endOffset,
  original: '',
  suggestion: '',
  category: 'grammar',
  severity: 'error',
  explanationVi: '',
  ...over,
});

describe('compose: khoảng số từ và đếm từ', () => {
  it('đề có khoảng riêng thì dùng; thiếu đầu nào hoặc viết tự do thì 20–300', () => {
    expect(wordRangeOf({ minWords: 50, maxWords: 100 })).toEqual({ minWords: 50, maxWords: 100 });
    expect(wordRangeOf({ minWords: null, maxWords: 120 })).toEqual({ minWords: 20, maxWords: 120 });
    expect(wordRangeOf(null)).toEqual(DEFAULT_WORD_RANGE);
  });

  it('trạng thái: rỗng, thiếu, đủ, vượt (đếm theo quy tắc chung)', () => {
    const range = { minWords: 3, maxWords: 5 };
    expect(checkWordCount('   ', range)).toMatchObject({ count: 0, status: 'empty' });
    expect(checkWordCount('one two', range)).toMatchObject({ count: 2, status: 'tooShort' });
    expect(checkWordCount("it's well-known here", range)).toMatchObject({ count: 3, status: 'ok' });
    expect(checkWordCount('a b c d e f', range)).toMatchObject({ count: 6, status: 'tooLong' });
  });

  it('đề gợi ý → đề đã chọn promptSource bank, giữ khoảng số từ', () => {
    expect(choiceFromBankPrompt({ questionId: 'q1', text: 'Describe', done: false, taskType: 'email', minWords: 50, maxWords: 100 })).toMatchObject({
      promptSource: 'bank',
      questionId: 'q1',
      ragCacheId: null,
      promptText: 'Describe',
      minWords: 50,
      maxWords: 100,
    });
  });
});

describe('submitErrors: mã lỗi openapi → trạng thái màn', () => {
  it.each([
    [{ status: 0, code: 'NETWORK_ERROR' }, { kind: 'network' }],
    [{ status: 422, code: 'LEVEL_REQUIRED' }, { kind: 'levelRequired' }],
    [{ status: 409, code: 'ONBOARDING_INCOMPLETE' }, { kind: 'levelRequired' }],
    [
      { status: 422, code: 'WORD_COUNT_OUT_OF_RANGE', details: { wordCount: 12, minWords: 50, maxWords: 100 } },
      { kind: 'wordCount', wordCount: 12, minWords: 50, maxWords: 100 },
    ],
    [
      { status: 429, code: 'WRITING_QUOTA_EXCEEDED', details: { submissionId: 's', status: 'draft', dailyLimit: 5, resetsAt: '2026-12-10T17:00:00.000Z' } },
      { kind: 'quota', dailyLimit: 5, resetsAt: '2026-12-10T17:00:00.000Z' },
    ],
    [{ status: 429, code: 'WRITING_QUOTA_EXCEEDED' }, { kind: 'quota', dailyLimit: null, resetsAt: null }],
    [{ status: 404, code: 'PROMPT_NOT_FOUND' }, { kind: 'promptNotFound' }],
    [{ status: 409, code: 'SUBMISSION_ID_CONFLICT' }, { kind: 'conflict' }],
    [{ status: 409, code: 'DRAFT_DELETED' }, { kind: 'draftDeleted' }],
    [{ status: 503, code: 'MOCK_FORCED_ERROR' }, { kind: 'unknown' }],
    [new Error('boom'), { kind: 'unknown' }],
  ])('%o', (input, expected) => {
    expect(toWritingError(input)).toEqual(expected);
  });
});

describe('feedback: tô lỗi theo vị trí, điểm trên thang 10', () => {
  const text = 'My family have four people. He work here.';

  it('cắt đúng đoạn theo offset của server, giữ thứ tự và toàn bộ chữ', () => {
    const segs = highlightSegments(text, [issue(31, 35), issue(10, 14)]);
    expect(segs.map((s) => [s.text, s.issue?.startOffset ?? null])).toEqual([
      ['My family ', null],
      ['have', 10],
      [' four people. He ', null],
      ['work', 31],
      [' here.', null],
    ]);
    expect(segs.map((s) => s.text).join('')).toBe(text);
  });

  it('bỏ lỗi chồng lấn, rỗng hoặc ngoài bài', () => {
    const segs = highlightSegments(text, [issue(10, 20), issue(12, 14), issue(5, 5), issue(40, 99)]);
    expect(segs.filter((s) => s.issue).map((s) => s.issue!.startOffset)).toEqual([10]);
    expect(segs.map((s) => s.text).join('')).toBe(text);
  });

  it('điểm 0–100 hiện thang 10 một chữ số thập phân', () => {
    expect(scoreOutOfTen(70)).toBe('7.0');
    expect(scoreOutOfTen(85)).toBe('8.5');
    expect(scoreOutOfTen(100)).toBe('10.0');
    expect(scoreOutOfTen(0)).toBe('0.0');
  });

  it('mức nhận xét suy từ số sao server trả (BR-18)', () => {
    expect([0, 1, 2, 3, 4, 5].map(scoreBand)).toEqual(['needsWork', 'needsWork', 'needsWork', 'fair', 'good', 'good']);
  });

  it('bốn tiêu chí theo thứ tự SRS', () => {
    expect(criteriaRows({ grammar: 15, vocabulary: 18, coherence: 20, task_achievement: 22 })).toEqual([
      { key: 'task_achievement', score: 22 },
      { key: 'coherence', score: 20 },
      { key: 'vocabulary', score: 18 },
      { key: 'grammar', score: 15 },
    ]);
    expect(criteriaRows(null)).toBeNull();
  });
});

describe('history: cột xu hướng và loại lỗi hay gặp', () => {
  it('lấy N bài gần nhất, cũ → mới, chiều cao theo điểm', () => {
    const trend = [10, 20, 30, 40].map((score, i) => ({ submissionId: `s${i}`, gradedAt: `2026-12-0${i + 1}T00:00:00Z`, score }));
    expect(trendBars(trend, 3)).toEqual([
      { submissionId: 's1', score: 20, ratio: 0.2 },
      { submissionId: 's2', score: 30, ratio: 0.3 },
      { submissionId: 's3', score: 40, ratio: 0.4 },
    ]);
  });

  it('tối đa 3 loại lỗi, nhiều nhất trước', () => {
    expect(
      topIssues([
        { category: 'spelling', count: 1 },
        { category: 'grammar', count: 5 },
        { category: 'word_choice', count: 3 },
        { category: 'punctuation', count: 2 },
      ]).map((c) => c.category),
    ).toEqual(['grammar', 'word_choice', 'punctuation']);
  });
});

describe('waitForGrading', () => {
  const sub = (status: WritingSubmission['status']): WritingSubmission => ({
    submissionId: 's1',
    status,
    promptSource: 'freeform',
    submittedText: 'x',
    wordCount: 1,
    rewrites: [],
    issues: [],
    vocabSuggestions: [],
  });

  const repoReturning = (...statuses: WritingSubmission['status'][]) => {
    const getSubmission = vi.fn<WritingRepository['getSubmission']>();
    for (const s of statuses) getSubmission.mockResolvedValueOnce(sub(s));
    return { getSubmission } as unknown as WritingRepository;
  };

  it('hỏi đến khi graded, báo từng bản mới', async () => {
    const repo = repoReturning('pending', 'pending', 'graded');
    const updates: string[] = [];
    const sleep = vi.fn(async () => undefined);
    const result = await createWritingUseCases(repo).waitForGrading('s1', { intervalMs: 1000, timeoutMs: 10_000, sleep, onUpdate: (s) => updates.push(s.status) });
    expect(result.status).toBe('graded');
    expect(updates).toEqual(['pending', 'pending', 'graded']);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('retry_queued và failed cũng dừng (GAP-10)', async () => {
    for (const status of ['retry_queued', 'failed'] as const) {
      const result = await createWritingUseCases(repoReturning('pending', status)).waitForGrading('s1', {
        intervalMs: 1,
        timeoutMs: 100,
        sleep: async () => undefined,
      });
      expect(result.status).toBe(status);
    }
  });

  it('hết thời gian chờ hoặc rời màn thì trả bản mới nhất (vẫn pending)', async () => {
    const timeout = await createWritingUseCases(repoReturning('pending', 'pending', 'pending')).waitForGrading('s1', {
      intervalMs: 1000,
      timeoutMs: 2000,
      sleep: async () => undefined,
    });
    expect(timeout.status).toBe('pending');
    let cancelled = false;
    const repo = repoReturning('pending', 'graded');
    const left = await createWritingUseCases(repo).waitForGrading('s1', {
      intervalMs: 1000,
      timeoutMs: 10_000,
      sleep: async () => {
        cancelled = true;
      },
      isCancelled: () => cancelled,
    });
    expect(left.status).toBe('pending');
    expect(repo.getSubmission).toHaveBeenCalledTimes(1);
  });
});

describe('gradingStage: trạng thái màn Đang chấm', () => {
  it('theo status bài nộp; pending quá thời gian chờ → slow', async () => {
    const { gradingStage } = await import('./feedback');
    expect(gradingStage({ status: 'graded', nextRetryAt: null }, false)).toEqual({ kind: 'graded' });
    expect(gradingStage({ status: 'retry_queued', nextRetryAt: '2026-12-11T08:05:00Z' }, false)).toEqual({ kind: 'retryQueued', nextRetryAt: '2026-12-11T08:05:00Z' });
    expect(gradingStage({ status: 'retry_queued' }, true)).toEqual({ kind: 'retryQueued', nextRetryAt: null });
    expect(gradingStage({ status: 'failed', nextRetryAt: null }, true)).toEqual({ kind: 'failed' });
    expect(gradingStage({ status: 'pending', nextRetryAt: null }, false)).toEqual({ kind: 'pending' });
    expect(gradingStage({ status: 'pending', nextRetryAt: null }, true)).toEqual({ kind: 'slow' });
  });
});

describe('buildSubmitInput: tiêu đề bài tự do (API-56)', () => {
  it('tự do có tiêu đề thì gửi kèm (đã chuẩn hoá); không có thì không gửi trường', () => {
    expect(buildSubmitInput('s1', null, 'text', '  My  trip ')).toEqual({ submissionId: 's1', promptSource: 'freeform', text: 'text', title: 'My trip' });
    expect(buildSubmitInput('s1', null, 'text', '   ')).toEqual({ submissionId: 's1', promptSource: 'freeform', text: 'text' });
  });
  it('đề có sẵn không gửi tiêu đề', () => {
    const prompt = { promptSource: 'bank' as const, promptText: 'p', cacheHit: false, questionId: 'q1' };
    expect(buildSubmitInput('s1', prompt, 'text', 'x')).toEqual({ submissionId: 's1', promptSource: 'bank', promptQuestionId: 'q1', text: 'text' });
  });
});

describe('toWritingError: bài không còn', () => {
  it('404 SUBMISSION_NOT_FOUND → submissionNotFound', () => {
    expect(toWritingError({ status: 404, code: 'SUBMISSION_NOT_FOUND' })).toEqual({ kind: 'submissionNotFound' });
  });
});
