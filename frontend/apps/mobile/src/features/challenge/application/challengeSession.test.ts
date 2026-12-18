import { describe, expect, it, vi } from 'vitest';
import type { SnapshotStore } from '../../../core/application/snapshot';
import { currentQuestion, judge, mcqDirection, provisionalScore, toOpenError, wordsToReview, type ChallengeProgress, type ChallengeSubmission } from './challengeSession';
import { ChallengeOpenFailure, createChallengeUseCases } from './challengeUseCases';
import type { ChallengeQuestion, ChallengeSession } from './types';

const item = (over: Partial<ChallengeQuestion> = {}): ChallengeQuestion => ({
  itemId: 'i1',
  position: 1,
  vocabId: 'v1',
  type: 'mcq',
  source: 'due_review',
  prompt: 'uncle',
  options: ['chú', 'cô'],
  hint: null,
  answerLength: null,
  audioUrl: null,
  correctAnswer: 'chú',
  word: { word: 'uncle', meaning: 'chú', ipa: null, partOfSpeech: null, exampleSentence: null, exampleMeaning: null },
  ...over,
});

const session: ChallengeSession = {
  sessionId: 's1',
  type: 'daily',
  challengeDate: '2026-12-18',
  status: 'in_progress',
  starsEarned: null,
  maxStars: 5,
  correctCount: null,
  totalCount: 2,
  items: [item(), item({ itemId: 'i2', position: 2 })],
};

function memory<T>(initial: T | null = null): SnapshotStore<T> {
  let value = initial;
  return { load: async () => value, save: async (_u, v) => void (value = v), clear: async () => void (value = null) };
}

function memoryOutbox() {
  const byUser = new Map<string, ChallengeSubmission[]>();
  return {
    list: async (u: string) => byUser.get(u) ?? [],
    replace: async (u: string, items: ChallengeSubmission[]) => void byUser.set(u, items),
  };
}

const stores = () => ({ hub: memory<never>(), session: memory<ChallengeSession>(), progress: memory<ChallengeProgress>(), outbox: memoryOutbox() });
const graded = {
  sessionId: 's1',
  type: 'daily' as const,
  correctCount: 1,
  totalCount: 2,
  starsEarned: 2,
  maxStars: 5,
  currentStreak: 3,
  reviewCardsUpdated: 2,
  alreadyCompleted: false,
};
const answer = { itemId: 'i1', answer: 'chú', answeredAt: '2026-12-18T01:00:00Z' };
const now = () => new Date(2026, 11, 18, 9);

describe('challengeSession', () => {
  it('câu hiện tại là câu chưa trả lời đầu tiên', () => {
    expect(currentQuestion(session, [])?.itemId).toBe('i1');
    expect(currentQuestion(session, [answer])?.itemId).toBe('i2');
    expect(currentQuestion(session, [answer, { ...answer, itemId: 'i2' }])).toBeNull();
  });

  it('chấm tạm: gõ chữ không phân biệt hoa thường; không có đáp án thì null', () => {
    expect(judge(item({ type: 'spelling', correctAnswer: 'uncle' }), ' Uncle ')).toBe(true);
    expect(judge(item(), 'cô')).toBe(false);
    expect(judge(item({ correctAnswer: null }), 'chú')).toBeNull();
  });

  it('chiều hỏi trắc nghiệm', () => {
    expect(mcqDirection(item())).toBe('toMeaning');
    expect(mcqDirection(item({ prompt: 'chú' }))).toBe('toWord');
    expect(mcqDirection(item({ word: null }))).toBeNull();
  });

  it('mã lỗi mở phiên', () => {
    expect(toOpenError({ status: 409, code: 'WEEKLY_TODAY' }, true)).toBe('weeklyToday');
    expect(toOpenError({ status: 0 }, false)).toBe('offline');
    expect(toOpenError({ status: 500 }, true)).toBe('unknown');
  });
});

describe('mở phiên', () => {
  const repo = (getSession: () => Promise<ChallengeSession>) => ({ getSession, getHub: vi.fn(), submit: vi.fn() });

  it('giữ câu đã trả lời; mất mạng thì dùng bản lưu cùng ngày', async () => {
    const s = stores();
    const getSession = vi.fn(async () => session);
    const useCases = createChallengeUseCases(repo(getSession), s, now);
    await useCases.open('u', 'daily', true);
    await useCases.saveProgress('u', 's1', [answer]);
    getSession.mockRejectedValue({ status: 0 });
    await expect(useCases.open('u', 'daily', false)).resolves.toEqual({ session, answers: [answer] });
  });

  it('bản lưu của ngày khác không dùng lại', async () => {
    const s = stores();
    await s.session.save('u', { ...session, challengeDate: '2026-12-17' });
    const useCases = createChallengeUseCases(repo(async () => Promise.reject({ status: 0 })), s, now);
    await expect(useCases.open('u', 'daily', false)).rejects.toEqual(new ChallengeOpenFailure('offline'));
  });
});

describe('phiên hết hạn', () => {
  it('restart bỏ phiên và câu đã trả lời đã lưu', async () => {
    const s = stores();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn() }, s, now);
    await s.session.save('u', session);
    await s.progress.save('u', { sessionId: 's1', answers: [answer] });
    await useCases.restart();
    expect(await s.session.load('u')).toBeNull();
    expect(await s.progress.load('u')).toBeNull();
  });
});

describe('nộp bài', () => {
  const make = (submit: () => Promise<typeof graded>) => {
    const s = stores();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit }, s, now);
    return { s, useCases };
  };

  it('mất mạng hoặc server lỗi thì vào hàng chờ, có mạng thì gửi và báo kết quả', async () => {
    const submit = vi.fn(async () => graded);
    const { s, useCases } = make(submit);
    await s.session.save('u', session);
    await expect(useCases.submit('u', 's1', [answer], false)).resolves.toEqual({ kind: 'queued' });
    expect(submit).not.toHaveBeenCalled();
    submit.mockRejectedValueOnce({ status: 503 });
    await expect(useCases.submit('u', 's1', [answer], true)).resolves.toEqual({ kind: 'queued' });
    expect(await useCases.pendingCount('u')).toBe(1);

    const seen: number[] = [];
    useCases.onSynced((r) => seen.push(r.starsEarned));
    await expect(useCases.syncPending('u')).resolves.toBe(1);
    expect(seen).toEqual([2]);
    expect(await useCases.pendingCount('u')).toBe(0);
    expect((await s.session.load('u'))?.status).toBe('completed');
  });

  it('lỗi do yêu cầu thì ném ra và không giữ trong hàng chờ', async () => {
    const { useCases } = make(async () => Promise.reject({ status: 404, code: 'CHALLENGE_NOT_FOUND' }));
    await expect(useCases.submit('u', 's1', [answer], true)).rejects.toMatchObject({ status: 404 });
    expect(await useCases.pendingCount('u')).toBe(0);
  });

  it('CHALLENGE_INCOMPLETE là lỗi vĩnh viễn: ném ra, giữ bản ghi rejected và không gửi lại', async () => {
    const submit = vi.fn(async (): Promise<typeof graded> => Promise.reject({ status: 422, code: 'CHALLENGE_INCOMPLETE' }));
    const { s, useCases } = make(submit);
    await expect(useCases.submit('u', 's1', [answer], true)).rejects.toMatchObject({ status: 422, code: 'CHALLENGE_INCOMPLETE' });
    expect(await s.outbox.list('u')).toEqual([{ sessionId: 's1', answers: [answer], rejectedCode: 'CHALLENGE_INCOMPLETE' }]);
    expect(await useCases.pendingCount('u')).toBe(0);
    await expect(useCases.syncPending('u')).resolves.toBe(0);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('bài chờ bị 422 CHALLENGE_INCOMPLETE khi đồng bộ thì đánh dấu rejected, lần sau không gửi lại', async () => {
    const submit = vi
      .fn<() => Promise<typeof graded>>()
      .mockRejectedValueOnce({ status: 503 })
      .mockRejectedValueOnce({ status: 422, code: 'CHALLENGE_INCOMPLETE' });
    const { s, useCases } = make(submit);
    await expect(useCases.submit('u', 's1', [answer], true)).resolves.toEqual({ kind: 'queued' });
    await expect(useCases.syncPending('u')).resolves.toBe(0);
    expect((await s.outbox.list('u'))[0]?.rejectedCode).toBe('CHALLENGE_INCOMPLETE');
    expect(await useCases.pendingCount('u')).toBe(0);
    await expect(useCases.syncPending('u')).resolves.toBe(0);
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it('số câu đúng tạm và từ cần ôn', () => {
    const wrong = { ...answer, itemId: 'i2', answer: 'cô' };
    expect(provisionalScore(session, [answer, wrong])).toEqual({ correct: 1, total: 2 });
    expect(wordsToReview(session, [answer, wrong])).toEqual([{ word: 'uncle', meaning: 'chú' }]);
  });
});
