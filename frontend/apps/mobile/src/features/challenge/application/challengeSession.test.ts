import { describe, expect, it, vi } from 'vitest';
import type { SnapshotStore } from '../../../core/application/snapshot';
import { currentQuestion, judge, mcqDirection, toOpenError } from './challengeSession';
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

const stores = () => ({ hub: memory<never>(), session: memory<ChallengeSession>(), progress: memory<never>() });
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
