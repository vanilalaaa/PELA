import {
  GENERATOR_VERSION,
  composeChallenge,
  deterministicQuestionId,
  distinctVocabCount,
  fnv1a32,
  generateItems,
  isWeak,
  SM2_DEFAULTS,
  type DueVocabInput,
  type VocabItemInput,
} from '@pela/domain';
import type { ChallengeQuestion, ChallengeSession, ChallengeType, OfflineSessionPayload } from './types';

/**
 * UC-21 A1, UC-22 (ADR 0014): sinh Daily (và Weekly vào Chủ nhật) trên máy khi mất mạng và chưa có phiên của hôm nay, từ dữ liệu đã kéo về bằng
 * `GET /sync/pull`. Cùng luật với server (`ChallengeService.create`): seed = fnv1a32("{userId}:{date}:{type}"), sessionId =
 * `deterministicQuestionId(seed, 0)`, chọn từ bằng `composeChallenge`, sinh câu bằng `generateItems`. Server dựng lại và
 * chấm từ đáp án thô (BR-23); đáp án đúng ở đây chỉ để báo đúng/sai tạm trên máy.
 */

/** Một thẻ SM-2 đã kéo về (bảng `review_card`). */
export interface LocalReviewCard {
  cardId: string;
  vocabId: string;
  inPool: boolean;
  /** YYYY-MM-DD. */
  nextReviewDate: string;
  needsReinforcement: boolean;
  consecutiveIncorrectCount: number;
  /** Số lần sai tích lũy ở Lesson/Final Test trước khi vào pool (`error_count`). */
  errorCount: number;
  /** Lần ôn gần nhất (ms); null = chưa ôn lần nào. */
  lastReviewedAt: number | null;
}

/** Một từ đã kéo về (bảng `vocabulary`). */
export interface LocalVocab {
  vocabId: string;
  word: string;
  meaning: string;
  ipa: string | null;
  partOfSpeech: string | null;
  exampleSentence: string | null;
  exampleMeaning: string | null;
  audioUrl: string | null;
}

/** Từ của một Lesson đã publish, kèm Topic chứa Lesson (K23: chủ đề và cấp lấy từ Topic). */
export interface LocalLessonWord {
  vocabId: string;
  topicName: string;
  topicLevel: string;
  topicOrder: number;
}

export interface OfflineChallengeData {
  /** Cấp CEFR hiện tại của learner; null = chưa xếp cấp. */
  level: string | null;
  /** `config.values` của lần pull gần nhất; null = chưa pull lần nào. */
  config: {
    dailySizeByMinutes: Record<string, number>;
    generatorVersion: number;
    /** Vắng (dữ liệu cũ) thì không sinh Weekly offline. */
    weeklySizeByMinutes?: Record<string, number>;
    weeklyMinWords?: number;
    /** Mục tiêu phút học (khóa tra `*SizeByMinutes`); null = chưa có. Vắng (config cũ) thì dùng khóa nhỏ nhất như trước. */
    dailyGoalMinutes?: number | null;
    /** `srs.weak_error_count` (BR-6). Vắng (config cũ) thì chỉ xét `consecutiveIncorrectCount` như trước. */
    weakErrorCount?: number;
  } | null;
  cards: LocalReviewCard[];
  vocabulary: LocalVocab[];
  lessonWords: LocalLessonWord[];
  /** Từ của các Lesson learner đã học xong (K9: nguồn của Weekly khi thẻ trong pool không đủ). */
  learnedVocabIds?: string[];
}

/** Đọc dữ liệu đã kéo về của một learner. */
export interface OfflineChallengeSource {
  load(userId: string): Promise<OfflineChallengeData>;
}

export type OfflineUnavailable = 'notSynced' | 'generatorMismatch' | 'onboarding' | 'noContent';

/**
 * Cỡ bài Daily/Weekly như `ChallengePolicy.size` của server: tra khóa theo mục tiêu phút học; null, vắng hoặc không tìm thấy
 * khóa thì dùng mức của khóa nhỏ nhất (API-88).
 */
export function dailySize(sizeByMinutes: Record<string, number>, goalMinutes: number | null = null): number {
  if (goalMinutes != null && sizeByMinutes[String(goalMinutes)] !== undefined) return sizeByMinutes[String(goalMinutes)]!;
  const keys = Object.keys(sizeByMinutes)
    .map(Number)
    .filter((k) => Number.isFinite(k))
    .sort((a, b) => a - b);
  return keys.length ? sizeByMinutes[String(keys[0])]! : 0;
}

/**
 * Thẻ yếu như `findDue` của server (BR-6), dùng `isWeak` của domain (test vector `sm2-cases.json` chung với JUnit): lần ôn gần
 * nhất sai, hoặc chưa ôn lần nào và `errorCount >= weakErrorCount`. Không có `weakErrorCount` (config cũ) thì chỉ xét vế đầu.
 */
export function isWeakCard(card: LocalReviewCard, weakErrorCount?: number): boolean {
  if (weakErrorCount === undefined) return card.consecutiveIncorrectCount > 0;
  const state = { easinessFactor: 0, repetitions: 0, intervalDays: 0, needsReinforcement: false, consecutiveFailures: card.consecutiveIncorrectCount, errorCount: card.errorCount };
  return isWeak(state, card.lastReviewedAt !== null, { ...SM2_DEFAULTS, weakErrorCount });
}

/**
 * Thẻ đến hạn theo SM2.DueList (`JdbcReviewCardAdapter.findDue`): trong pool và `nextReviewDate <= today`, xếp
 * cần củng cố trước, rồi thẻ yếu (`isWeakCard`), rồi quá hạn lâu hơn, rồi `cardId`.
 */
export function dueList(cards: readonly LocalReviewCard[], today: string, weakErrorCount?: number): DueVocabInput[] {
  const weak = (c: LocalReviewCard) => isWeakCard(c, weakErrorCount);
  return cards
    .filter((c) => c.inPool && c.nextReviewDate <= today)
    .sort(
      (a, b) =>
        Number(b.needsReinforcement) - Number(a.needsReinforcement) ||
        Number(weak(b)) - Number(weak(a)) ||
        (a.nextReviewDate < b.nextReviewDate ? -1 : a.nextReviewDate > b.nextReviewDate ? 1 : 0) ||
        (a.cardId < b.cardId ? -1 : a.cardId > b.cardId ? 1 : 0),
    )
    .map((c) => ({ vocabId: c.vocabId, weak: weak(c) || c.needsReinforcement }));
}

export const offlineSeed = (userId: string, date: string, type: ChallengeType) => fnv1a32(`${userId}:${date}:${type}`);

export type OfflineBuild = { kind: 'built'; session: ChallengeSession } | { kind: 'unavailable'; reason: OfflineUnavailable };

/** Ngày YYYY-MM-DD là Chủ nhật (ngày Weekly, BR-17). */
export const isSunday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() === 0;

/**
 * Sinh phiên của ngày `today` (YYYY-MM-DD theo giờ learner) cho loại `requested`. Weekly chỉ vào Chủ nhật; ít từ khác nhau hơn
 * `weeklyMinWords` thì phát Daily thay (K9), như `ChallengeSelection.plan` của server.
 */
export function buildOfflineChallenge(userId: string, today: string, requested: ChallengeType, data: OfflineChallengeData): OfflineBuild {
  if (requested === 'daily') return buildOfflineDaily(userId, today, data);
  if (!data.config) return { kind: 'unavailable', reason: 'notSynced' };
  if (data.config.generatorVersion !== GENERATOR_VERSION) return { kind: 'unavailable', reason: 'generatorMismatch' };
  if (!data.level) return { kind: 'unavailable', reason: 'onboarding' };
  const { weeklySizeByMinutes, weeklyMinWords } = data.config;
  if (!isSunday(today) || !weeklySizeByMinutes || weeklyMinWords === undefined) return { kind: 'unavailable', reason: 'noContent' };
  const vocab = new Set(data.vocabulary.map((v) => v.vocabId));
  const poolIds = data.cards.filter((c) => c.inPool && vocab.has(c.vocabId)).map((c) => c.vocabId);
  const inPool = new Set(poolIds);
  const seed = offlineSeed(userId, today, 'weekly');
  const targets = composeChallenge({
    seed,
    size: dailySize(weeklySizeByMinutes, data.config.dailyGoalMinutes),
    mode: 'weekly',
    due: dueList(data.cards, today, data.config.weakErrorCount).filter((d) => vocab.has(d.vocabId)),
    otherPool: poolIds,
    newVocab: [],
    learnedVocab: [...new Set(data.learnedVocabIds ?? [])].filter((v) => vocab.has(v) && !inPool.has(v)),
  });
  if (distinctVocabCount(targets) < weeklyMinWords) return buildOfflineDaily(userId, today, data);
  return assemble(userId, today, 'weekly', seed, targets, data);
}

/** Sinh phiên Daily offline của ngày `today` (YYYY-MM-DD theo giờ learner). */
export function buildOfflineDaily(userId: string, today: string, data: OfflineChallengeData): OfflineBuild {
  if (!data.config) return { kind: 'unavailable', reason: 'notSynced' };
  if (data.config.generatorVersion !== GENERATOR_VERSION) return { kind: 'unavailable', reason: 'generatorMismatch' };
  if (!data.level) return { kind: 'unavailable', reason: 'onboarding' };

  const vocab = new Map(data.vocabulary.map((v) => [v.vocabId, v]));
  const levelWords = levelWordsOf(data, vocab);
  const poolIds = data.cards.filter((c) => c.inPool).map((c) => c.vocabId);
  const inPool = new Set(poolIds);
  const seed = offlineSeed(userId, today, 'daily');
  const targets = composeChallenge({
    seed,
    size: dailySize(data.config.dailySizeByMinutes, data.config.dailyGoalMinutes),
    mode: 'daily',
    due: dueList(data.cards, today, data.config.weakErrorCount).filter((d) => vocab.has(d.vocabId)),
    otherPool: poolIds,
    newVocab: [...levelWords.keys()].filter((v) => !inPool.has(v)),
  });
  return assemble(userId, today, 'daily', seed, targets, data);
}

function assemble(
  userId: string,
  today: string,
  type: ChallengeType,
  seed: number,
  targets: ReturnType<typeof composeChallenge>,
  data: OfflineChallengeData,
): OfflineBuild {
  if (targets.length === 0) return { kind: 'unavailable', reason: 'noContent' };
  const vocab = new Map(data.vocabulary.map((v) => [v.vocabId, v]));
  const levelWords = levelWordsOf(data, vocab);
  const entry = (id: string): VocabItemInput => {
    const v = vocab.get(id)!;
    const t = levelWords.get(id);
    return { vocabId: id, word: v.word, meaning: v.meaning, exampleSentence: v.exampleSentence, audioUrl: v.audioUrl, topic: t?.topicName ?? null, cefrLevel: t?.topicLevel ?? null };
  };
  const pool = new Map<string, VocabItemInput>();
  for (const id of levelWords.keys()) pool.set(id, entry(id));
  for (const t of targets) if (!pool.has(t.vocabId)) pool.set(t.vocabId, entry(t.vocabId));
  const generated = generateItems(
    seed,
    targets.map((t) => ({ vocab: pool.get(t.vocabId)!, source: t.source })),
    [...pool.values()],
  );

  const items: ChallengeQuestion[] = generated.map((g) => {
    const v = vocab.get(g.vocabId)!;
    return {
      itemId: g.questionId,
      position: g.position,
      vocabId: g.vocabId,
      type: g.type,
      source: g.source as ChallengeQuestion['source'],
      prompt: g.prompt,
      options: g.options,
      hint: g.hint,
      answerLength: g.answerLength,
      audioUrl: g.audioUrl,
      correctAnswer: g.correctAnswer,
      word: { word: v.word, meaning: v.meaning, ipa: v.ipa, partOfSpeech: v.partOfSpeech, exampleSentence: v.exampleSentence, exampleMeaning: v.exampleMeaning },
    };
  });
  const offline: OfflineSessionPayload = {
    type,
    challengeDate: today,
    items: generated.map((g) => ({
      itemId: g.questionId,
      position: g.position,
      vocabId: g.vocabId,
      type: g.type,
      direction: g.direction,
      source: g.source as OfflineSessionPayload['items'][number]['source'],
      prompt: g.prompt,
      options: g.options,
    })),
  };
  return {
    kind: 'built',
    session: {
      sessionId: deterministicQuestionId(seed, 0),
      type,
      challengeDate: today,
      status: 'in_progress',
      starsEarned: null,
      // BR-16, BR-17: Daily tối đa 5 sao, Weekly 6.
      maxStars: type === 'weekly' ? 6 : 5,
      correctCount: null,
      totalCount: items.length,
      items,
      offline,
    },
  };
}

/** Từ của cấp: từ trong Lesson của Topic đúng cấp; một từ ở nhiều Topic thì lấy Topic đứng trước (K23). */
function levelWordsOf(data: OfflineChallengeData, vocab: ReadonlyMap<string, LocalVocab>): Map<string, LocalLessonWord> {
  const levelWords = new Map<string, LocalLessonWord>();
  for (const w of [...data.lessonWords].filter((w) => w.topicLevel === data.level).sort((a, b) => a.topicOrder - b.topicOrder)) {
    if (!levelWords.has(w.vocabId) && vocab.has(w.vocabId)) levelWords.set(w.vocabId, w);
  }
  return levelWords;
}
