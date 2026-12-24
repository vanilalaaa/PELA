import { describe, expect, it } from 'vitest';
import challengeFixture from '@pela/fixtures/mock/challenge.json';
import { GENERATOR_VERSION, deterministicQuestionId, fnv1a32, isPayloadConsistentWithVocab } from '@pela/domain';
import { buildOfflineDaily, dailySize, dueList, type LocalReviewCard, type OfflineChallengeData } from './offlineChallenge';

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
