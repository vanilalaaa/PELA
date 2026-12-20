import { describe, expect, it, vi } from 'vitest';
import generatorCases from '@pela/fixtures/item-generator-cases.json';
import { expectedAnswerForVocab, type GeneratedQuestionType, type McqDirection } from '@pela/domain';
import type { SnapshotStore } from '../../../core/application/snapshot';
import type { ChallengeOutbox } from './ChallengeOutbox';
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

function memoryOutbox(): ChallengeOutbox & { rows(u: string): { sessionId: string; rejected: string | null }[] } {
  const byUser = new Map<string, Map<string, { s: ChallengeSubmission; rejected: string | null }>>();
  const of = (u: string) => byUser.get(u) ?? byUser.set(u, new Map()).get(u)!;
  return {
    enqueue: async (u, s) => void of(u).set(s.sessionId, { s, rejected: null }),
    pending: async (u) => [...of(u).values()].filter((r) => !r.rejected).map((r) => r.s),
    markRejected: async (u, id, code) => {
      const row = of(u).get(id);
      if (row) row.rejected = code;
    },
    rejectedCode: async (u, id) => of(u).get(id)?.rejected ?? null,
    remove: async (u, id) => void of(u).delete(id),
    rows: (u) => [...of(u).values()].map((r) => ({ sessionId: r.s.sessionId, rejected: r.rejected })),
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
  reviewWords: null,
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

  it('chấm tạm khớp vector chấm của @pela/domain (cùng fixture với server)', () => {
    for (const c of generatorCases.grading_cases) {
      const v = generatorCases.catalogue.find((x) => x.vocab_id === c.vocab_id)!;
      const vocab = { vocabId: v.vocab_id, word: v.word, meaning: v.meaning, exampleSentence: null, audioUrl: null, topic: null, cefrLevel: null };
      const direction = (c.direction as McqDirection | null) ?? null;
      const spec = { type: c.type as GeneratedQuestionType, direction, options: c.options };
      const word = { word: v.word, meaning: v.meaning, ipa: null, partOfSpeech: null, exampleSentence: null, exampleMeaning: null };
      // Đề mcq: prompt là từ (word_to_meaning) hoặc nghĩa (meaning_to_word); mcqDirection đọc lại chiều hỏi từ đó.
      const prompt = direction === 'meaning_to_word' ? v.meaning : v.word;
      const q = item({ type: spec.type, options: c.options, prompt, word, correctAnswer: expectedAnswerForVocab(spec, vocab) });
      expect(judge(q, c.user_answer ?? ''), c.id).toBe(c.expected_correct);
    }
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
    await expect(useCases.open('u', 'daily', false)).resolves.toEqual({ session, answers: [answer], review: [] });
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

describe('lỗi khi gửi bài chờ', () => {
  const queued = async (error: unknown, clock = now) => {
    const s = stores();
    const submit = vi.fn<() => Promise<typeof graded>>().mockRejectedValue(error);
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit }, s, clock);
    await s.outbox.enqueue('u', { sessionId: 's1', answers: [answer] });
    return { s, submit, useCases };
  };

  it.each([
    ['401 (đã làm mới token mà vẫn bị từ chối)', { status: 401, code: 'UNAUTHORIZED' }],
    ['429', { status: 429, code: 'TOO_MANY_REQUESTS' }],
    ['mất mạng', { status: 0, code: 'NETWORK_ERROR' }],
    ['5xx', { status: 503, code: 'SERVICE_UNAVAILABLE' }],
    ['mã lạ', { status: 400, code: 'SOMETHING_ELSE' }],
  ])('%s: giữ trong hàng chờ để gửi lại', async (_name, error) => {
    const { useCases } = await queued(error);
    await expect(useCases.syncPending('u')).resolves.toBe(0);
    expect(await useCases.pendingCount('u')).toBe(1);
    await expect(useCases.submit('u', 's1', [answer], true)).resolves.toEqual({ kind: 'queued' });
    expect(await useCases.pendingCount('u')).toBe(1);
  });

  it('404: bỏ khỏi hàng chờ khi đồng bộ nền', async () => {
    const { useCases } = await queued({ status: 404, code: 'CHALLENGE_NOT_FOUND' });
    await expect(useCases.syncPending('u')).resolves.toBe(0);
    expect(await useCases.pendingCount('u')).toBe(0);
  });

  it('429: tôn trọng Retry-After, hết hạn mới gửi lại', async () => {
    let t = new Date(2026, 11, 18, 9).getTime();
    const { useCases, submit } = await queued({ status: 429, code: 'TOO_MANY_REQUESTS', retryAfterSec: 30 }, () => new Date(t));
    await useCases.syncPending('u');
    expect(submit).toHaveBeenCalledTimes(1);
    t += 29_000;
    await useCases.syncPending('u');
    await expect(useCases.submit('u', 's1', [answer], true)).resolves.toEqual({ kind: 'queued' });
    expect(submit).toHaveBeenCalledTimes(1);
    t += 2_000;
    await useCases.syncPending('u');
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it('429 không có Retry-After: giữ một khoảng mặc định', async () => {
    let t = new Date(2026, 11, 18, 9).getTime();
    const { useCases, submit } = await queued({ status: 429 }, () => new Date(t));
    await useCases.syncPending('u');
    t += 59_000;
    await useCases.syncPending('u');
    expect(submit).toHaveBeenCalledTimes(1);
  });
});

describe('từ cần ôn lại của phiên đã xong', () => {
  const wrong = { ...answer, itemId: 'i2', answer: 'cô' };
  const done = { ...session, status: 'completed' as const, starsEarned: 2, correctCount: 1 };

  it('lưu cùng kết quả, mở lại bài đã xong (online hoặc offline) vẫn có danh sách', async () => {
    const s = stores();
    const getSession = vi.fn(async () => session);
    const useCases = createChallengeUseCases({ getSession, getHub: vi.fn(), submit: vi.fn(async () => graded) }, s, now);
    await useCases.open('u', 'daily', true);
    await expect(useCases.submit('u', 's1', [answer, wrong], true)).resolves.toMatchObject({ kind: 'graded' });
    expect((await s.session.load('u'))?.reviewWords).toEqual([{ word: 'uncle', meaning: 'chú' }]);

    // Tiến độ đã xoá khi đồng bộ; mở lại khi offline đọc từ bản lưu.
    getSession.mockRejectedValue({ status: 0 });
    const offline = await useCases.open('u', 'daily', false);
    expect(offline.answers).toEqual([]);
    expect(offline.review).toEqual([{ word: 'uncle', meaning: 'chú' }]);

    // Online: server trả phiên đã xong nhưng chưa có danh sách; app giữ danh sách của chính phiên đó.
    getSession.mockResolvedValue(done);
    const online = await useCases.open('u', 'daily', true);
    expect(online.review).toEqual([{ word: 'uncle', meaning: 'chú' }]);
  });

  it('phiên khác thì không mượn danh sách của phiên trước', async () => {
    const s = stores();
    await s.session.save('u', { ...done, reviewWords: [{ word: 'old', meaning: 'cũ' }] });
    const next = { ...session, sessionId: 's2' };
    const useCases = createChallengeUseCases({ getSession: vi.fn(async () => next), getHub: vi.fn(), submit: vi.fn() }, s, now);
    expect((await useCases.open('u', 'daily', true)).review).toEqual([]);
  });

  it('đồng bộ nền cũng lưu danh sách', async () => {
    const s = stores();
    await s.session.save('u', session);
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn(async () => graded) }, s, now);
    await useCases.submit('u', 's1', [answer, wrong], false);
    await useCases.syncPending('u');
    expect((await s.session.load('u'))?.reviewWords).toEqual([{ word: 'uncle', meaning: 'chú' }]);
  });
});

describe('đồng bộ nền bị từ chối (onRejected)', () => {
  const run = async (error: unknown) => {
    const s = stores();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn().mockRejectedValue(error) }, s, now);
    await s.outbox.enqueue('u', { sessionId: 's1', answers: [answer] });
    const seen: [string, string][] = [];
    useCases.onRejected((id, reason) => seen.push([id, reason]));
    await useCases.syncPending('u');
    return { s, useCases, seen };
  };

  it('404: bỏ khỏi hàng chờ và báo "gone"', async () => {
    const { useCases, seen } = await run({ status: 404, code: 'CHALLENGE_NOT_FOUND' });
    expect(seen).toEqual([['s1', 'gone']]);
    expect(await useCases.pendingCount('u')).toBe(0);
  });

  it('422 CHALLENGE_INCOMPLETE: giữ bản ghi bị từ chối và báo "incomplete"', async () => {
    const { s, useCases, seen } = await run({ status: 422, code: 'CHALLENGE_INCOMPLETE' });
    expect(seen).toEqual([['s1', 'incomplete']]);
    expect(await s.outbox.rejectedCode('u', 's1')).toBe('CHALLENGE_INCOMPLETE');
    expect(await useCases.pendingCount('u')).toBe(0);
  });

  it('422 VALIDATION_FAILED (mã khác): vẫn là lỗi vĩnh viễn, báo "incomplete", Hub hết chờ đồng bộ', async () => {
    const { s, useCases, seen } = await run({ status: 422, code: 'VALIDATION_FAILED' });
    expect(seen).toEqual([['s1', 'incomplete']]);
    expect(await s.outbox.rejectedCode('u', 's1')).toBe('VALIDATION_FAILED');
    expect(await useCases.pendingCount('u')).toBe(0);
  });

  it('422 khi nộp trực tiếp: đánh dấu rejected và ném lỗi cho màn hình', async () => {
    const s = stores();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn().mockRejectedValue({ status: 422, code: 'VALIDATION_FAILED' }) }, s, now);
    await expect(useCases.submit('u', 's1', [answer], true)).rejects.toMatchObject({ status: 422 });
    expect(await s.outbox.rejectedCode('u', 's1')).toBe('VALIDATION_FAILED');
    expect(await useCases.pendingCount('u')).toBe(0);
  });

  it.each([[401], [429], [503], [0]])('lỗi tạm %i: không báo từ chối, vẫn chờ gửi', async (status) => {
    const { useCases, seen } = await run({ status });
    expect(seen).toEqual([]);
    expect(await useCases.pendingCount('u')).toBe(1);
  });

  it('huỷ theo dõi thì không nhận nữa', async () => {
    const s = stores();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn().mockRejectedValue({ status: 404 }) }, s, now);
    await s.outbox.enqueue('u', { sessionId: 's1', answers: [answer] });
    const listener = vi.fn();
    useCases.onRejected(listener)();
    await useCases.syncPending('u');
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('đồng bộ không đụng tiến độ phiên khác', () => {
  const run = async (progressOf: string) => {
    const s = stores();
    const submit = vi.fn(async () => graded);
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit }, s, now);
    await s.outbox.enqueue('u', { sessionId: 's1', answers: [answer] });
    await s.progress.save('u', { sessionId: progressOf, answers: [answer] });
    await useCases.syncPending('u');
    return s;
  };

  it('bài hôm trước đồng bộ xong thì tiến độ dở của phiên hôm nay còn nguyên', async () => {
    const s = await run('today-session');
    expect(await s.progress.load('u')).toEqual({ sessionId: 'today-session', answers: [answer] });
  });

  it('tiến độ của chính phiên vừa đồng bộ thì được xoá', async () => {
    const s = await run('s1');
    expect(await s.progress.load('u')).toBeNull();
  });

  it('bản lưu phiên hôm nay cũng không bị đánh dấu xong nhầm', async () => {
    const s = stores();
    await s.session.save('u', { ...session, sessionId: 'today-session' });
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn(async () => graded) }, s, now);
    await s.outbox.enqueue('u', { sessionId: 's1', answers: [answer] });
    await useCases.syncPending('u');
    expect((await s.session.load('u'))?.status).toBe('in_progress');
  });
});

describe('409 ALREADY_COMPLETED', () => {
  const conflict = { status: 409, code: 'ALREADY_COMPLETED', details: { starsEarned: 4, correctCount: 10, totalCount: 12 } };
  const make = async (error: unknown = conflict) => {
    const s = stores();
    const submit = vi.fn<() => Promise<typeof graded>>().mockRejectedValue(error);
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit }, s, now);
    await s.session.save('u', { ...session, maxStars: 5 });
    return { s, submit, useCases };
  };

  it('nộp trực tiếp: bỏ khỏi hàng chờ và trả kết quả đã có (nút Thử lại chuyển sang kết quả)', async () => {
    const { s, useCases } = await make();
    const out = await useCases.submit('u', 's1', [answer], true);
    expect(out).toMatchObject({ kind: 'graded', result: { sessionId: 's1', starsEarned: 4, correctCount: 10, totalCount: 12, alreadyCompleted: true, currentStreak: null } });
    expect(await useCases.pendingCount('u')).toBe(0);
    expect(s.outbox.rows('u')).toEqual([]);
    expect((await s.session.load('u'))?.status).toBe('completed');
  });

  it('đồng bộ nền: bỏ khỏi hàng chờ, tính là đã đồng bộ và báo cho màn hình', async () => {
    const { useCases } = await make();
    await useCases.submit('u', 's1', [answer], false);
    expect(await useCases.pendingCount('u')).toBe(1);
    const seen: number[] = [];
    useCases.onSynced((r) => seen.push(r.starsEarned));
    await expect(useCases.syncPending('u')).resolves.toBe(1);
    expect(seen).toEqual([4]);
    expect(await useCases.pendingCount('u')).toBe(0);
  });

  it('409 mã khác hoặc thiếu details thì không coi là đã xong: giữ lại', async () => {
    for (const error of [{ status: 409, code: 'WEEKLY_TODAY' }, { status: 409, code: 'ALREADY_COMPLETED' }]) {
      const { useCases } = await make(error);
      await expect(useCases.submit('u', 's1', [answer], true)).resolves.toEqual({ kind: 'queued' });
      expect(await useCases.pendingCount('u')).toBe(1);
    }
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
    expect(s.outbox.rows('u')).toEqual([{ sessionId: 's1', rejected: 'CHALLENGE_INCOMPLETE' }]);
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
    expect(await s.outbox.rejectedCode('u', 's1')).toBe('CHALLENGE_INCOMPLETE');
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

describe('từ cần ôn lại từ server (API-60)', () => {
  const serverWords = [{ word: 'server-word', meaning: 'nghĩa server' }];

  it('đồng bộ: dùng danh sách của server và lưu cùng bản phiên đã xong', async () => {
    const s = stores();
    await s.session.save('u', session);
    const useCases = createChallengeUseCases(
      { getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn(async () => ({ ...graded, reviewWords: serverWords })) },
      s,
      now,
    );
    await s.outbox.enqueue('u', { sessionId: 's1', answers: [answer] });
    await useCases.syncPending('u');
    expect((await s.session.load('u'))?.reviewWords).toEqual(serverWords);
  });

  it('server không trả (409 đã nộp): giữ bản tính tạm từ đáp án đã trả lời', async () => {
    const s = stores();
    await s.session.save('u', session);
    const conflict = { status: 409, code: 'ALREADY_COMPLETED', details: { starsEarned: 4, correctCount: 10, totalCount: 12 } };
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn().mockRejectedValue(conflict) }, s, now);
    await s.outbox.enqueue('u', { sessionId: 's1', answers: [answer] });
    await useCases.syncPending('u');
    expect((await s.session.load('u'))?.reviewWords).toEqual(wordsToReview(session, [answer]));
  });

  it('mở lại phiên đã xong: danh sách của server thắng bản đã lưu', async () => {
    const s = stores();
    await s.session.save('u', { ...session, reviewWords: [{ word: 'cũ', meaning: 'cũ' }] });
    const done = { ...session, status: 'completed' as const, reviewWords: serverWords };
    const useCases = createChallengeUseCases({ getSession: vi.fn(async () => done), getHub: vi.fn(), submit: vi.fn() }, s, now);
    expect((await useCases.open('u', 'daily', true)).review).toEqual(serverWords);
  });
});

describe('onSettled (Hub bỏ nhãn "Chờ đồng bộ")', () => {
  const settle = async (submit: () => Promise<typeof graded>) => {
    const s = stores();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn(submit) }, s, now);
    const listener = vi.fn();
    const off = useCases.onSettled(listener);
    await s.outbox.enqueue('u', { sessionId: 's1', answers: [answer] });
    await useCases.syncPending('u');
    return { listener, off, useCases };
  };

  it('báo khi bài được chấm', async () => {
    const { listener } = await settle(async () => graded);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('báo khi bài bị từ chối (422 CHALLENGE_INCOMPLETE)', async () => {
    const { listener } = await settle(() => Promise.reject({ status: 422, code: 'CHALLENGE_INCOMPLETE' }));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('không báo khi giữ lại để gửi lại (5xx) và sau khi hủy theo dõi', async () => {
    const { listener, off, useCases } = await settle(() => Promise.reject({ status: 503 }));
    expect(listener).not.toHaveBeenCalled();
    off();
    await useCases.syncPending('u');
    expect(listener).not.toHaveBeenCalled();
  });
});
