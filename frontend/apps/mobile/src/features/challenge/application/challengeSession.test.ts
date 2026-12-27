import { describe, expect, it, vi } from 'vitest';
import generatorCases from '@pela/fixtures/item-generator-cases.json';
import { expectedAnswerForVocab, type GeneratedQuestionType, type McqDirection } from '@pela/domain';
import type { SnapshotStore } from '../../../core/application/snapshot';
import type { ChallengeOutbox } from './ChallengeOutbox';
import { currentQuestion, judge, mcqDirection, provisionalScore, toOpenError, wordsToReview, type ChallengeProgress, type ChallengeSubmission } from './challengeSession';
import { ChallengeDayPassedError, ChallengeOpenFailure, createChallengeUseCases, goneMessage } from './challengeUseCases';
import type { OutboxFate, OutboxOutcome } from '../../../core/application/outboxFate';
import type { ChallengeQuestion, ChallengeResult, ChallengeSession } from './types';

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

describe('lỗi khi nộp trực tiếp', () => {
  it('429: tôn trọng Retry-After, hết hạn mới gửi lại', async () => {
    let t = new Date(2026, 11, 18, 9).getTime();
    const s = stores();
    const submit = vi.fn<() => Promise<typeof graded>>().mockRejectedValue({ status: 429, code: 'TOO_MANY_REQUESTS', retryAfterSec: 30 });
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit }, s, () => new Date(t));
    await expect(useCases.submit('u', 's1', [answer], true)).resolves.toEqual({ kind: 'queued' });
    t += 29_000;
    await expect(useCases.submit('u', 's1', [answer], true)).resolves.toEqual({ kind: 'queued' });
    expect(submit).toHaveBeenCalledTimes(1);
    t += 2_000;
    await useCases.submit('u', 's1', [answer], true);
    expect(submit).toHaveBeenCalledTimes(2);
    expect(await useCases.pendingCount('u')).toBe(1);
  });
});

const accepted = (over: Partial<OutboxOutcome> = {}): OutboxFate => ({
  kind: 'done',
  status: 'accepted',
  outcome: { correctCount: 1, totalCount: 2, starsEarned: 2, starsAdded: 2, ...over },
});
const submission = { sessionId: 's1', answers: [answer] };

describe('số phận sau sync push (applySyncFate)', () => {
  const make = async () => {
    const s = stores();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn() }, s, now);
    await s.outbox.enqueue('u', submission);
    const rejected: [string, string][] = [];
    const synced: ChallengeResult[] = [];
    useCases.onRejected((id, reason) => rejected.push([id, reason]));
    useCases.onSynced((r) => synced.push(r));
    return { s, useCases, rejected, synced };
  };

  it('accepted: bỏ khỏi hàng chờ, phiên đã lưu thành xong theo số liệu của server và báo onSynced', async () => {
    const { s, useCases, synced } = await make();
    await s.session.save('u', session);
    await useCases.applySyncFate('u', submission, accepted());
    expect(await useCases.pendingCount('u')).toBe(0);
    expect(synced).toMatchObject([{ sessionId: 's1', correctCount: 1, totalCount: 2, starsEarned: 2, alreadyCompleted: false }]);
    expect(await s.session.load('u')).toMatchObject({ status: 'completed', correctCount: 1, starsEarned: 2, reviewWords: [] });
  });

  it('duplicate: bài đã nộp trước đó, coi là đã xong', async () => {
    const { useCases, synced } = await make();
    await useCases.applySyncFate('u', submission, { kind: 'done', status: 'duplicate', outcome: { correctCount: 2, totalCount: 2, starsEarned: 4, starsAdded: 0 } });
    expect(synced).toMatchObject([{ starsEarned: 4, alreadyCompleted: true }]);
    expect(await useCases.pendingCount('u')).toBe(0);
  });

  it('push không trả danh sách từ cần ôn: tính tạm từ đáp án đã trả lời', async () => {
    const { s, useCases } = await make();
    await s.session.save('u', session);
    const wrong = { ...answer, itemId: 'i2', answer: 'cô' };
    await useCases.applySyncFate('u', { sessionId: 's1', answers: [answer, wrong] }, accepted());
    expect((await s.session.load('u'))?.reviewWords).toEqual([{ word: 'uncle', meaning: 'chú' }]);
  });

  it.each([
    ['retry', { kind: 'retry', code: 'INTERNAL_ERROR' } as OutboxFate],
    ['unanswered', { kind: 'unanswered' } as OutboxFate],
  ])('%s: giữ trong hàng chờ, không báo gì', async (_name, fate) => {
    const { useCases, rejected, synced } = await make();
    await useCases.applySyncFate('u', submission, fate);
    expect(await useCases.pendingCount('u')).toBe(1);
    expect(rejected).toEqual([]);
    expect(synced).toEqual([]);
  });

  it.each(['CHALLENGE_INCOMPLETE', 'VALIDATION_FAILED'])('drop %s: giữ bản ghi bị từ chối và báo "incomplete"', async (code) => {
    const { s, useCases, rejected } = await make();
    await useCases.applySyncFate('u', submission, { kind: 'drop', code, details: null });
    expect(rejected).toEqual([['s1', 'incomplete']]);
    expect(await s.outbox.rejectedCode('u', 's1')).toBe(code);
    expect(await useCases.pendingCount('u')).toBe(0);
  });

  it.each(['CHALLENGE_NOT_FOUND', 'OFFLINE_SESSION_EXPIRED', 'OFFLINE_SESSION_INVALID'])('drop %s: bỏ khỏi hàng chờ và báo "gone"', async (code) => {
    const { s, useCases, rejected } = await make();
    await useCases.applySyncFate('u', submission, { kind: 'drop', code, details: null });
    expect(rejected).toEqual([['s1', 'gone']]);
    expect(s.outbox.rows('u')).toEqual([]);
  });

  it('báo kèm mã lỗi để màn chọn câu: CHALLENGE_NOT_FOUND → "không tìm thấy", mã khác giữ "hết hạn"', async () => {
    const s = stores();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn() }, s, now);
    await s.outbox.enqueue('u', submission);
    const codes: (string | undefined)[] = [];
    useCases.onRejected((_id, _reason, code) => codes.push(code));
    await useCases.applySyncFate('u', submission, { kind: 'drop', code: 'CHALLENGE_NOT_FOUND', details: null });
    expect(codes).toEqual(['CHALLENGE_NOT_FOUND']);
    expect(goneMessage(codes[0])).toBe('notFound');
    expect(goneMessage('OFFLINE_SESSION_EXPIRED')).toBe('expired');
    expect(goneMessage(undefined)).toBe('expired');
  });

  it('huỷ theo dõi thì không nhận nữa', async () => {
    const s = stores();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn() }, s, now);
    const listener = vi.fn();
    useCases.onRejected(listener)();
    await useCases.applySyncFate('u', submission, { kind: 'drop', code: 'CHALLENGE_NOT_FOUND', details: null });
    expect(listener).not.toHaveBeenCalled();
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

});

describe('đồng bộ không đụng tiến độ phiên khác', () => {
  const run = async (progressOf: string) => {
    const s = stores();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn() }, s, now);
    await s.outbox.enqueue('u', submission);
    await s.progress.save('u', { sessionId: progressOf, answers: [answer] });
    await useCases.applySyncFate('u', submission, accepted());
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
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn() }, s, now);
    await useCases.applySyncFate('u', submission, accepted());
    expect((await s.session.load('u'))?.status).toBe('in_progress');
  });
});

describe('422 khi nộp trực tiếp', () => {
  it('422 khi nộp trực tiếp: đánh dấu rejected và ném lỗi cho màn hình', async () => {
    const s = stores();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn().mockRejectedValue({ status: 422, code: 'VALIDATION_FAILED' }) }, s, now);
    await expect(useCases.submit('u', 's1', [answer], true)).rejects.toMatchObject({ status: 422 });
    expect(await s.outbox.rejectedCode('u', 's1')).toBe('VALIDATION_FAILED');
    expect(await useCases.pendingCount('u')).toBe(0);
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
    await useCases.applySyncFate('u', submission, accepted());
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
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('số câu đúng tạm và từ cần ôn', () => {
    const wrong = { ...answer, itemId: 'i2', answer: 'cô' };
    expect(provisionalScore(session, [answer, wrong])).toEqual({ correct: 1, total: 2 });
    expect(wordsToReview(session, [answer, wrong])).toEqual([{ word: 'uncle', meaning: 'chú' }]);
  });
});

describe('từ cần ôn lại từ server (API-60)', () => {
  const serverWords = [{ word: 'server-word', meaning: 'nghĩa server' }];

  it('mở lại phiên đã xong: danh sách của server thắng bản đã lưu', async () => {
    const s = stores();
    await s.session.save('u', { ...session, reviewWords: [{ word: 'cũ', meaning: 'cũ' }] });
    const done = { ...session, status: 'completed' as const, reviewWords: serverWords };
    const useCases = createChallengeUseCases({ getSession: vi.fn(async () => done), getHub: vi.fn(), submit: vi.fn() }, s, now);
    expect((await useCases.open('u', 'daily', true)).review).toEqual(serverWords);
  });
});

describe('onSettled (Hub bỏ nhãn "Chờ đồng bộ")', () => {
  const settle = async (fate: OutboxFate) => {
    const s = stores();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn() }, s, now);
    const listener = vi.fn();
    const off = useCases.onSettled(listener);
    await s.outbox.enqueue('u', submission);
    await useCases.applySyncFate('u', submission, fate);
    return { listener, off, useCases };
  };

  it('báo khi bài được chấm', async () => {
    const { listener } = await settle(accepted());
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('báo khi bài bị từ chối (CHALLENGE_INCOMPLETE)', async () => {
    const { listener } = await settle({ kind: 'drop', code: 'CHALLENGE_INCOMPLETE', details: null });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('không báo khi giữ lại để gửi lại và sau khi hủy theo dõi', async () => {
    const { listener, off, useCases } = await settle({ kind: 'retry', code: 'INTERNAL_ERROR' });
    expect(listener).not.toHaveBeenCalled();
    off();
    await useCases.applySyncFate('u', submission, accepted());
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('Daily sinh offline (UC-21 A1)', () => {
  const offline: NonNullable<ChallengeSession['offline']> = {
    type: 'daily',
    challengeDate: '2026-12-18',
    items: [{ itemId: 'i1', position: 1, vocabId: 'v1', type: 'mcq', direction: 'word_to_meaning', source: 'new_vocab', prompt: 'uncle', options: ['chú', 'cô'] }],
  };
  const built: ChallengeSession = { ...session, sessionId: 'off-1', offline };
  const offlineData = { level: 'A2', config: { dailySizeByMinutes: { '5': 10 }, generatorVersion: 1 }, cards: [], vocabulary: [], lessonWords: [] };
  const failing = () => ({ getSession: vi.fn(async () => Promise.reject({ status: 0 })), getHub: vi.fn(), submit: vi.fn() });

  it('mất mạng, chưa có phiên hôm nay: sinh từ dữ liệu pull và lưu lại', async () => {
    const s = stores();
    const words = Array.from({ length: 10 }, (_, i) => ({ vocabId: `v${i}`, word: `word${i}`, meaning: `nghĩa ${i}`, ipa: null, partOfSpeech: null, exampleSentence: null, exampleMeaning: null, audioUrl: null }));
    const load = vi.fn(async () => ({ ...offlineData, vocabulary: words, lessonWords: words.map((w, i) => ({ vocabId: w.vocabId, topicName: 'Family', topicLevel: 'A2', topicOrder: i })) }));
    const useCases = createChallengeUseCases(failing(), { ...s, offline: { load } }, now);
    const opened = await useCases.open('u', 'daily', false);
    expect(load).toHaveBeenCalledWith('u');
    expect(opened.session).toMatchObject({ type: 'daily', challengeDate: '2026-12-18', totalCount: 10 });
    expect(opened.session.offline?.items).toHaveLength(10);
    expect(await s.session.load('u')).toEqual(opened.session);
  });

  it('không đủ dữ liệu, lỗi đọc, Weekly hoặc lỗi không phải mất mạng: báo lỗi như cũ', async () => {
    const s = stores();
    const none = createChallengeUseCases(failing(), { ...s, offline: { load: async () => ({ ...offlineData, config: null }) } }, now);
    await expect(none.open('u', 'daily', false)).rejects.toEqual(new ChallengeOpenFailure('offline'));
    const broken = createChallengeUseCases(failing(), { ...s, offline: { load: async () => Promise.reject(new Error('db')) } }, now);
    await expect(broken.open('u', 'daily', false)).rejects.toEqual(new ChallengeOpenFailure('offline'));
    const load = vi.fn(async () => offlineData);
    const weekly = createChallengeUseCases(failing(), { ...s, offline: { load } }, now);
    await expect(weekly.open('u', 'weekly', false)).rejects.toEqual(new ChallengeOpenFailure('offline'));
    const noContent = createChallengeUseCases({ getSession: async () => Promise.reject({ status: 409, code: 'NO_CHALLENGE_CONTENT' }), getHub: vi.fn(), submit: vi.fn() }, { ...s, offline: { load } }, now);
    await expect(noContent.open('u', 'daily', true)).rejects.toEqual(new ChallengeOpenFailure('noContent'));
    // Weekly đọc dữ liệu nhưng hôm nay (thứ Sáu) không phải ngày Weekly nên không sinh; 409 thì không đọc.
    expect(load).toHaveBeenCalledTimes(1);
    expect(await s.session.load('u')).toBeNull();
  });

  it('có mạng lại: làm tiếp phiên offline đã lưu, không lấy phiên server đè các câu đã trả lời', async () => {
    const s = stores();
    await s.session.save('u', built);
    await s.progress.save('u', { sessionId: 'off-1', answers: [answer] });
    const getSession = vi.fn(async () => session);
    const useCases = createChallengeUseCases({ getSession, getHub: vi.fn(), submit: vi.fn() }, s, now);
    await expect(useCases.open('u', 'daily', true)).resolves.toEqual({ session: built, answers: [answer], review: [] });
    expect(getSession).not.toHaveBeenCalled();
    // Phiên offline của ngày trước thì lấy phiên server.
    await s.session.save('u', { ...built, challengeDate: '2026-12-17' });
    await expect(useCases.open('u', 'daily', true)).resolves.toMatchObject({ session: { sessionId: 's1' } });
  });

  it('nộp: chỉ ghi outbox kèm phiên, không nộp thẳng dù có mạng', async () => {
    const s = stores();
    await s.session.save('u', built);
    const submit = vi.fn();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit }, s, now);
    await expect(useCases.submit('u', 'off-1', [answer], true)).resolves.toEqual({ kind: 'queued' });
    expect(submit).not.toHaveBeenCalled();
    expect(await s.outbox.pending('u')).toEqual([{ sessionId: 'off-1', answers: [answer], offlineSession: offline }]);
  });

  it('làm qua nửa đêm: nộp khi đã sang ngày mới thì báo ngay, không đưa vào outbox bài chắc chắn bị từ chối', async () => {
    const s = stores();
    await s.session.save('u', built);
    const submit = vi.fn();
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit }, s, () => new Date(2026, 11, 19, 0, 10));
    await expect(useCases.submit('u', 'off-1', [answer], true)).rejects.toBeInstanceOf(ChallengeDayPassedError);
    expect(await s.outbox.pending('u')).toEqual([]);
    expect(submit).not.toHaveBeenCalled();
  });

  it('server từ chối phiên offline (OFFLINE_SESSION_INVALID): bỏ bản ghi và bản lưu để mở lại phiên server', async () => {
    const s = stores();
    await s.session.save('u', built);
    await s.progress.save('u', { sessionId: 'off-1', answers: [answer] });
    const sub = { sessionId: 'off-1', answers: [answer], offlineSession: offline };
    await s.outbox.enqueue('u', sub);
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn() }, s, now);
    const rejected = vi.fn();
    useCases.onRejected(rejected);
    await useCases.applySyncFate('u', sub, { kind: 'drop', code: 'OFFLINE_SESSION_INVALID', details: { field: 'items' } });
    expect(s.outbox.rows('u')).toEqual([]);
    expect(await s.session.load('u')).toBeNull();
    expect(await s.progress.load('u')).toBeNull();
    expect(rejected).toHaveBeenCalledWith('off-1', 'gone', 'OFFLINE_SESSION_INVALID');
  });

  it('server chấm phiên offline: ghi kết quả vào bản lưu', async () => {
    const s = stores();
    await s.session.save('u', built);
    const sub = { sessionId: 'off-1', answers: [answer], offlineSession: offline };
    await s.outbox.enqueue('u', sub);
    const useCases = createChallengeUseCases({ getSession: vi.fn(), getHub: vi.fn(), submit: vi.fn() }, s, now);
    await useCases.applySyncFate('u', sub, { kind: 'done', status: 'accepted', outcome: { correctCount: 1, totalCount: 2, starsEarned: 3 } });
    expect(s.outbox.rows('u')).toEqual([]);
    expect(await s.session.load('u')).toMatchObject({ sessionId: 'off-1', status: 'completed', starsEarned: 3, correctCount: 1 });
  });

  it('Weekly thiếu từ đã phát Daily thay (K9): mở lại Weekly lúc offline thì làm tiếp đúng phiên đó', async () => {
    const s = stores();
    await s.session.save('u', built);
    const useCases = createChallengeUseCases(failing(), s, now);
    await expect(useCases.open('u', 'weekly', false)).resolves.toMatchObject({ session: { sessionId: 'off-1', type: 'daily' } });
  });
});

describe('tiến độ phiên làm dở trên máy cho thẻ Home (GAP-152)', () => {
  const three = { ...session, totalCount: 3, items: [item(), item({ itemId: 'i2', position: 2 }), item({ itemId: 'i3', position: 3 })] };
  const setup = async (s: ChallengeSession | null, answers: string[] | null, progressSession = s?.sessionId ?? 's1', outbox?: 'pending' | 'rejected') => {
    const st = stores();
    if (s) await st.session.save('u1', s);
    const list = (answers ?? []).map((itemId) => ({ ...answer, itemId }));
    if (answers) await st.progress.save('u1', { sessionId: progressSession, answers: list });
    if (outbox) await st.outbox.enqueue('u1', { sessionId: progressSession, answers: list });
    if (outbox === 'rejected') await st.outbox.markRejected('u1', progressSession, 'CHALLENGE_INCOMPLETE');
    return createChallengeUseCases({} as never, st, now);
  };

  it('làm dở hôm nay: số câu đã trả lời và tổng số câu', async () => {
    const uc = await setup(three, ['i1', 'i2']);
    expect(await uc.localProgress('u1')).toEqual({ sessionId: 's1', type: 'daily', date: '2026-12-18', answered: 2, total: 3, queued: false });
  });

  it('đáp án trùng câu hoặc câu không thuộc phiên thì không đếm', async () => {
    const uc = await setup(three, ['i1', 'i1', 'lạ']);
    expect((await uc.localProgress('u1'))?.answered).toBe(1);
  });

  it.each([
    ['chưa có phiên', null, null],
    ['chưa trả lời câu nào', three, []],
    ['đã trả lời hết nhưng không có bài chờ gửi', three, ['i1', 'i2', 'i3']],
    ['phiên đã xong', { ...three, status: 'completed' as const }, ['i1']],
    ['phiên hôm qua còn sót', { ...three, challengeDate: '2026-12-17' }, ['i1']],
  ])('%s: không có tiến độ', async (_, s, answers) => {
    expect(await (await setup(s, answers)).localProgress('u1')).toBeNull();
  });

  it('làm xong khi offline, bài đang chờ gửi: báo đã xong, chờ đồng bộ', async () => {
    const uc = await setup(three, ['i1', 'i2', 'i3'], 's1', 'pending');
    expect(await uc.localProgress('u1')).toEqual({ sessionId: 's1', type: 'daily', date: '2026-12-18', answered: 3, total: 3, queued: true });
  });

  it('bài làm xong bị server từ chối (không còn chờ gửi): không báo chờ đồng bộ', async () => {
    expect(await (await setup(three, ['i1', 'i2', 'i3'], 's1', 'rejected')).localProgress('u1')).toBeNull();
  });

  it('tiến độ thuộc phiên khác: không có tiến độ', async () => {
    expect(await (await setup(three, ['i1'], 'khác')).localProgress('u1')).toBeNull();
  });
});
