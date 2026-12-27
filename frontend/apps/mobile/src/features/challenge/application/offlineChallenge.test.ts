import { describe, expect, it } from 'vitest';
import challengeFixture from '@pela/fixtures/mock/challenge.json';
import { GENERATOR_VERSION, deterministicQuestionId, fnv1a32, isPayloadConsistentWithVocab } from '@pela/domain';
import { buildOfflineChallenge, buildOfflineDaily, dailySize, dueList, isSunday, isWeakCard, type LocalReviewCard, type OfflineChallengeData } from './offlineChallenge';

const ME = 'de5e0000-0000-4000-8000-000000000001';
const TODAY = '2026-12-18';
const words = (challengeFixture as unknown as { vocabulary: { vocabId: string; word: string; meaning: string; exampleSentence: string | null; cefrLevel: string; topic: string }[] }).vocabulary;
const SIZES = { '5': 10, '10': 12, '20': 15 };

const card = (n: number, over: Partial<LocalReviewCard> = {}): LocalReviewCard => ({
  cardId: `card-${String(n).padStart(2, '0')}`,
  vocabId: words[n]!.vocabId,
  inPool: true,
  nextReviewDate: '2026-12-17',
  needsReinforcement: false,
  consecutiveIncorrectCount: 0,
  errorCount: 0,
  lastReviewedAt: null,
  ...over,
});

function data(over: Partial<OfflineChallengeData> = {}): OfflineChallengeData {
  return {
    level: 'A2',
    config: { dailySizeByMinutes: SIZES, generatorVersion: GENERATOR_VERSION },
    cards: [],
    vocabulary: words.map((w) => ({ vocabId: w.vocabId, word: w.word, meaning: w.meaning, ipa: null, partOfSpeech: null, exampleSentence: w.exampleSentence, exampleMeaning: null, audioUrl: null })),
    // Mỗi từ thuộc một Lesson của Topic cùng cấp với từ; Topic thứ tự theo cấp.
    lessonWords: words.map((w, i) => ({ vocabId: w.vocabId, topicName: w.topic, topicLevel: w.cefrLevel, topicOrder: i })),
    ...over,
  };
}

describe('dailySize', () => {
  it('lấy theo mục tiêu phút học khi biết, không thì mức của khoá nhỏ nhất (API-88)', () => {
    expect(dailySize(SIZES, 20)).toBe(15);
    expect(dailySize(SIZES)).toBe(10);
    expect(dailySize(SIZES, 30)).toBe(10);
    expect(dailySize({ '10': 12, '5': 10 })).toBe(10);
    expect(dailySize({})).toBe(0);
  });
});

describe('dueList (SM2.DueList)', () => {
  it('chỉ thẻ trong pool đã đến hạn; cần củng cố → yếu → quá hạn lâu → cardId', () => {
    const due = dueList(
      [
        card(1, { nextReviewDate: '2026-12-10' }),
        card(2, { nextReviewDate: '2026-12-19' }),
        card(3, { inPool: false }),
        card(4, { consecutiveIncorrectCount: 1 }),
        card(5, { needsReinforcement: true }),
        card(6, { nextReviewDate: TODAY }),
        card(7, { nextReviewDate: '2026-12-10' }),
      ],
      TODAY,
    );
    expect(due.map((d) => d.vocabId)).toEqual([5, 4, 1, 7, 6].map((n) => words[n]!.vocabId));
    expect(due.map((d) => d.weak)).toEqual([true, true, false, false, false]);
  });
});

describe('thẻ yếu theo srs.weak_error_count (BR-6, API-88)', () => {
  it('như findDue của server: sai lần ôn gần nhất, hoặc chưa ôn và errorCount >= weakErrorCount', () => {
    expect(isWeakCard(card(1, { consecutiveIncorrectCount: 1, lastReviewedAt: 1 }), 2)).toBe(true);
    expect(isWeakCard(card(1, { errorCount: 2 }), 2)).toBe(true);
    expect(isWeakCard(card(1, { errorCount: 1 }), 2)).toBe(false);
    expect(isWeakCard(card(1, { errorCount: 5, lastReviewedAt: 1 }), 2)).toBe(false);
  });

  it('config cũ không có weakErrorCount: chỉ xét consecutiveIncorrectCount như trước', () => {
    expect(isWeakCard(card(1, { errorCount: 9 }))).toBe(false);
    expect(isWeakCard(card(1, { consecutiveIncorrectCount: 1 }))).toBe(true);
  });

  it('dueList xếp thẻ chưa ôn nhiều lỗi lên trước thẻ quá hạn lâu hơn', () => {
    const cards = [card(1, { nextReviewDate: '2026-12-10' }), card(2, { errorCount: 3 })];
    expect(dueList(cards, TODAY, 2).map((d) => [d.vocabId, d.weak])).toEqual([
      [words[2]!.vocabId, true],
      [words[1]!.vocabId, false],
    ]);
    expect(dueList(cards, TODAY).map((d) => d.vocabId)).toEqual([words[1]!.vocabId, words[2]!.vocabId]);
  });
});

describe('cỡ bài theo mục tiêu phút học, khớp GET /challenge/daily (API-88)', () => {
  // challenge.daily.size_by_minutes và challenge.weekly.size_by_minutes của server (V1, V13).
  const DAILY = { '5': 10, '10': 12, '20': 15, '30': 15 };
  const WEEKLY = { '5': 25, '10': 30, '20': 35, '30': 40 };
  const config = (extra: Record<string, unknown>) => ({ dailySizeByMinutes: DAILY, generatorVersion: GENERATOR_VERSION, weakErrorCount: 2, ...extra });

  it.each([
    [5, 10],
    [10, 12],
    [20, 15],
    [30, 15],
    [null, 10],
  ] as const)('Daily với mục tiêu %s phút: %i câu', (goal, size) => {
    const built = buildOfflineDaily(ME, TODAY, data({ config: config({ dailyGoalMinutes: goal }) }));
    if (built.kind !== 'built') throw new Error(built.reason);
    expect(built.session.totalCount).toBe(size);
    expect(built.session.items).toHaveLength(size);
  });

  it('mục tiêu không có trong bảng cỡ bài: dùng khóa nhỏ nhất như ChallengePolicy.size', () => {
    const built = buildOfflineDaily(ME, TODAY, data({ config: config({ dailyGoalMinutes: 15 }) }));
    if (built.kind !== 'built') throw new Error(built.reason);
    expect(built.session.totalCount).toBe(10);
  });

  it('config lưu trước #60 (thiếu dailyGoalMinutes và weakErrorCount): giữ cách tính cũ, không lỗi', () => {
    const old = buildOfflineDaily(ME, TODAY, data({ config: { dailySizeByMinutes: DAILY, generatorVersion: GENERATOR_VERSION } }));
    const unset = buildOfflineDaily(ME, TODAY, data({ config: config({ dailyGoalMinutes: null }) }));
    if (old.kind !== 'built' || unset.kind !== 'built') throw new Error('not built');
    expect(old.session.totalCount).toBe(10);
    expect(old.session.items).toEqual(unset.session.items);
  });

  it('Weekly cũng theo mục tiêu phút học', () => {
    const SUNDAY = '2026-12-20';
    const a2 = words.filter((w) => w.cefrLevel === 'A2');
    const cards = a2.slice(0, 25).map((w, i) => card(0, { cardId: `c${i}`, vocabId: w.vocabId }));
    const weekly = (goal: number | null) => config({ weeklySizeByMinutes: WEEKLY, weeklyMinWords: 10, dailyGoalMinutes: goal });
    const sizes = [null, 10, 30].map((goal) => {
      const built = buildOfflineChallenge(ME, SUNDAY, 'weekly', data({ config: weekly(goal), cards }));
      if (built.kind !== 'built' || built.session.type !== 'weekly') throw new Error('not weekly');
      return built.session.totalCount;
    });
    expect(sizes).toEqual([25, 30, 40]);
  });
});

describe('buildOfflineDaily (UC-21 A1)', () => {
  it('chưa pull, khác phiên bản bộ sinh câu, chưa xếp cấp, không có từ: không sinh', () => {
    expect(buildOfflineDaily(ME, TODAY, data({ config: null }))).toEqual({ kind: 'unavailable', reason: 'notSynced' });
    expect(buildOfflineDaily(ME, TODAY, data({ config: { dailySizeByMinutes: SIZES, generatorVersion: GENERATOR_VERSION + 1 } }))).toEqual({
      kind: 'unavailable',
      reason: 'generatorMismatch',
    });
    expect(buildOfflineDaily(ME, TODAY, data({ level: null }))).toEqual({ kind: 'unavailable', reason: 'onboarding' });
    expect(buildOfflineDaily(ME, TODAY, data({ level: 'C2' }))).toEqual({ kind: 'unavailable', reason: 'noContent' });
  });

  it('sessionId và itemId theo seed của server; cỡ bài theo config; câu khớp từ vựng', () => {
    const built = buildOfflineDaily(ME, TODAY, data({ cards: [card(0, { consecutiveIncorrectCount: 2 }), card(1)] }));
    if (built.kind !== 'built') throw new Error(built.reason);
    const { session } = built;
    const seed = fnv1a32(`${ME}:${TODAY}:daily`);
    expect(session.sessionId).toBe(deterministicQuestionId(seed, 0));
    expect(session).toMatchObject({ type: 'daily', challengeDate: TODAY, status: 'in_progress', totalCount: 10, maxStars: 5 });
    expect(session.items.map((i) => i.itemId)).toEqual(session.items.map((_, i) => deterministicQuestionId(seed, i + 1)));
    // Thẻ đến hạn (từ B1) đi trước, yếu trước; phần còn lại là từ mới của cấp A2, mỗi từ một câu.
    expect(session.items.slice(0, 2).map((i) => [i.vocabId, i.source])).toEqual([
      [words[0]!.vocabId, 'weak'],
      [words[1]!.vocabId, 'due_review'],
    ]);
    const byId = new Map(words.map((w) => [w.vocabId, w]));
    expect(session.items.slice(2).every((i) => i.source === 'new_vocab' && byId.get(i.vocabId)!.cefrLevel === 'A2')).toBe(true);
    expect(new Set(session.items.map((i) => i.vocabId)).size).toBe(10);
    for (const o of session.offline!.items) {
      const w = byId.get(o.vocabId)!;
      expect(isPayloadConsistentWithVocab({ type: o.type, direction: o.direction ?? null, options: o.options }, { ...w, audioUrl: null, topic: null, cefrLevel: null })).toBe(true);
    }
    expect(session.offline).toMatchObject({ type: 'daily', challengeDate: TODAY });
    expect(session.offline!.items.map((i) => i.itemId)).toEqual(session.items.map((i) => i.itemId));
    expect(session.items.every((i) => i.correctAnswer && i.word)).toBe(true);
  });

  it('cùng dữ liệu cùng ngày cho cùng phiên; ngày khác cho phiên khác', () => {
    const a = buildOfflineDaily(ME, TODAY, data());
    const b = buildOfflineDaily(ME, TODAY, data());
    const c = buildOfflineDaily(ME, '2026-12-19', data());
    expect(a).toEqual(b);
    if (a.kind !== 'built' || c.kind !== 'built') throw new Error('not built');
    expect(c.session.sessionId).not.toBe(a.session.sessionId);
  });

  it('bỏ thẻ đến hạn mà từ chưa có trên máy', () => {
    const missing = card(0, { vocabId: 'ffffffff-0000-4000-8000-000000000000', needsReinforcement: true });
    const built = buildOfflineDaily(ME, TODAY, data({ cards: [missing] }));
    if (built.kind !== 'built') throw new Error(built.reason);
    expect(built.session.items.some((i) => i.vocabId === missing.vocabId)).toBe(false);
  });
});

describe('buildOfflineChallenge Weekly (UC-22, K9)', () => {
  const SUNDAY = '2026-12-20';
  const weekly = { dailySizeByMinutes: SIZES, generatorVersion: GENERATOR_VERSION, weeklySizeByMinutes: { '5': 25, '10': 30 }, weeklyMinWords: 10 };
  const a2 = words.filter((w) => w.cefrLevel === 'A2');

  it('Chủ nhật: thẻ trong pool rồi từ đã học, lặp tối đa 2 lần; đúng luật server', () => {
    expect(isSunday(SUNDAY)).toBe(true);
    const cards = a2.slice(0, 8).map((w, i) => card(0, { cardId: `c${i}`, vocabId: w.vocabId, nextReviewDate: i < 3 ? '2026-12-19' : '2026-12-30' }));
    const learned = a2.slice(8, 14).map((w) => w.vocabId);
    const built = buildOfflineChallenge(ME, SUNDAY, 'weekly', data({ config: weekly, cards, learnedVocabIds: [...learned, cards[0]!.vocabId] }));
    if (built.kind !== 'built') throw new Error(built.reason);
    const { session } = built;
    const seed = fnv1a32(`${ME}:${SUNDAY}:weekly`);
    expect(session).toMatchObject({ type: 'weekly', maxStars: 6, totalCount: 25, sessionId: deterministicQuestionId(seed, 0) });
    expect(session.offline?.type).toBe('weekly');
    const uses = new Map<string, number>();
    for (const i of session.items) uses.set(i.vocabId, (uses.get(i.vocabId) ?? 0) + 1);
    expect(uses.size).toBe(14);
    expect([...uses.values()].every((n) => n <= 2)).toBe(true);
    // Thẻ đến hạn trước, rồi thẻ khác trong pool, rồi từ đã học chưa vào pool (nguồn new_vocab).
    expect(session.items.slice(0, 3).every((i) => i.source === 'due_review')).toBe(true);
    expect(session.items.filter((i) => learned.includes(i.vocabId)).every((i) => i.source === 'new_vocab')).toBe(true);
    expect(session.items.map((i) => i.position)).toEqual(session.items.map((_, k) => k + 1));
  });

  it('ít từ khác nhau hơn weeklyMinWords: phát Daily thay (seed của Daily)', () => {
    const cards = a2.slice(0, 3).map((w, i) => card(0, { cardId: `c${i}`, vocabId: w.vocabId }));
    const built = buildOfflineChallenge(ME, SUNDAY, 'weekly', data({ config: weekly, cards }));
    if (built.kind !== 'built') throw new Error(built.reason);
    expect(built.session).toMatchObject({ type: 'daily', maxStars: 5, sessionId: deterministicQuestionId(fnv1a32(`${ME}:${SUNDAY}:daily`), 0) });
  });

  it('không phải Chủ nhật hoặc thiếu config Weekly: không sinh', () => {
    expect(buildOfflineChallenge(ME, TODAY, 'weekly', data({ config: weekly }))).toEqual({ kind: 'unavailable', reason: 'noContent' });
    expect(buildOfflineChallenge(ME, SUNDAY, 'weekly', data())).toEqual({ kind: 'unavailable', reason: 'noContent' });
    expect(buildOfflineChallenge(ME, SUNDAY, 'weekly', data({ config: null }))).toEqual({ kind: 'unavailable', reason: 'notSynced' });
  });
});

