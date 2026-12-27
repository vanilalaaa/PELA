import type { Schemas } from '@pela/api-contract';
import {
  composeChallenge,
  deterministicQuestionId,
  distinctVocabCount,
  expectedAnswerForVocab,
  isPayloadConsistentWithVocab,
  fnv1a32,
  generateItems,
  starsForSession,
  type StarBands,
  type VocabItemInput,
} from '@pela/domain';
import challengeFixture from '@pela/fixtures/mock/challenge.json';
import { fail, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import { dayNumber, learnerStats } from '../../../../core/infrastructure/fakeServer/learnerStats';
type ChallengeItemDto = Schemas['ChallengeSession']['items'][number];
type ChallengeSessionDto = Schemas['ChallengeSession'];
type ChallengeWordDto = Schemas['ChallengeWord'];
type ReviewWordDto = Schemas['ChallengeReviewWord'];

/**
 * `/practice/hub` và `/challenge/*` của server giả: chọn từ bằng `composeChallenge`, sinh câu bằng `generateItems` với
 * seed `fnv1a32("{userId}:{date}:{type}")` như openapi; từ vựng theo seed dev của backend. Chấm lại từ đáp án thô
 * (BR-23), ghi sao và ngày học vào sổ chung.
 */

type SeedWord = VocabItemInput & ChallengeWordDto;

export interface ChallengeFixture {
  settings: { dailySize: number; weeklySize: number; weeklyMinWords: number; starBands: StarBands };
  vocabulary: SeedWord[];
  due: { vocabId: string; needsReinforcement: boolean; weak: boolean }[];
  otherPool: string[];
}

export const CHALLENGE_FIXTURE = challengeFixture as unknown as ChallengeFixture;

export const CHALLENGE_SCENARIOS = {
  noDueCards: 'challenge.noDueCards',
  noContent: 'challenge.noContent',
  submitFailed: 'challenge.submitFailed',
  completed: 'challenge.completed',
  expired: 'challenge.expired',
  incomplete: 'challenge.incomplete',
  alreadyCompleted: 'challenge.alreadyCompleted',
  weeklyToday: 'weekly.today',
  weeklyNotToday: 'weekly.notToday',
} as const;

type ChallengeType = 'daily' | 'weekly';

interface Stored {
  userId: string;
  session: ChallengeSessionDto;
  result: { correctCount: number; starsEarned: number; reviewCardsUpdated: number; reviewWords: ReviewWordDto[] } | null;
}

interface ChallengeState {
  /** Theo `userId:date:type`. */
  sessions: Record<string, Stored>;
  /** Thẻ đã ôn hôm đó, theo `userId:date`. */
  reviewed: Record<string, string[]>;
}

/** 'YYYY-MM-DD' của ngày thứ `day` (cách tính ngày của sổ chung, Asia/Ho_Chi_Minh). */
const isoOfDay = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);
/** 0 = Chủ nhật; ngày 0 (01/01/1970) là thứ Năm. */
const weekday = (day: number) => (day + 4) % 7;

type OfflineSessionDto = NonNullable<Schemas['SyncRecordChallengeAnswers']['payload']['offlineSession']>;
const OFFLINE_SOURCES = new Set(['due_review', 'weak', 'new_vocab']);

/**
 * Phiên do app sinh lúc offline trong `POST /sync/push` (UC-21 A1), như `OfflineSessions.build` của backend: kiểm loại,
 * ngày (theo giờ learner của `completedAt`), `sessionId` và `itemId` đúng seed, vị trí 1..n, nguồn, câu khớp từ vựng; đáp án
 * đúng suy từ kho từ. Hợp lệ thì lưu phiên (thay phiên còn dở cùng ngày, giữ phiên đã xong) để nộp như phiên của server.
 * Trả mã lỗi `OFFLINE_SESSION_INVALID` kèm trường sai, hoặc null khi hợp lệ.
 */
export function adoptOfflineChallenge(
  server: FakeServer,
  userId: string,
  sessionId: string,
  offline: OfflineSessionDto,
  completedAt: string,
): { field: string } | null {
  const state = server.slice<ChallengeState>('challenge', () => ({ sessions: {}, reviewed: {} }));
  const byId = new Map(CHALLENGE_FIXTURE.vocabulary.map((v) => [v.vocabId, v]));
  if (offline.type !== 'daily' && offline.type !== 'weekly') return { field: 'type' };
  const day = Math.round(Date.parse(`${offline.challengeDate}T00:00:00Z`) / 86_400_000);
  if (offline.type === 'weekly' && weekday(day) !== 0) return { field: 'type' };
  if (isoOfDay(dayNumber(Date.parse(completedAt))) !== offline.challengeDate) return { field: 'challengeDate' };
  const seed = fnv1a32(`${userId}:${offline.challengeDate}:${offline.type}`);
  if (deterministicQuestionId(seed, 0) !== sessionId) return { field: 'sessionId' };
  const items: ChallengeItemDto[] = [];
  for (const item of [...offline.items].sort((a, b) => a.position - b.position)) {
    const word = byId.get(item.vocabId);
    const spec = { type: item.type, direction: item.direction ?? null, options: item.options };
    if (item.position !== items.length + 1 || deterministicQuestionId(seed, item.position) !== item.itemId || !OFFLINE_SOURCES.has(item.source)) {
      return { field: 'items' };
    }
    if (!word || !isPayloadConsistentWithVocab(spec, word)) return { field: 'items' };
    items.push({
      itemId: item.itemId,
      position: item.position,
      vocabId: item.vocabId,
      type: item.type,
      source: item.source,
      prompt: item.prompt,
      options: item.options,
      hint: null,
      answerLength: null,
      audioUrl: null,
      correctAnswer: expectedAnswerForVocab(spec, word),
      word: { word: word.word, meaning: word.meaning, ipa: word.ipa, partOfSpeech: word.partOfSpeech, exampleSentence: word.exampleSentence, exampleMeaning: word.exampleMeaning },
    });
  }
  if (items.length === 0) return { field: 'items' };
  const key = `${userId}:${offline.challengeDate}:${offline.type}`;
  if (state.get().sessions[key]?.result) return null;
  const session: ChallengeSessionDto = {
    sessionId,
    type: offline.type,
    challengeDate: offline.challengeDate,
    status: 'in_progress',
    starsEarned: null,
    correctCount: null,
    maxStars: offline.type === 'weekly' ? 6 : 5,
    totalCount: items.length,
    items,
  };
  state.set({ ...state.get(), sessions: { ...state.get().sessions, [key]: { userId, session, result: null } } });
  return null;
}

export interface ChallengeHandlerDeps {
  /** Cỡ bài theo mục tiêu phút học của learner giả (`ChallengePolicy.size`); vắng thì dùng cỡ cố định của fixture. */
  sizeOf?: (type: ChallengeType) => number;
}

export function registerChallengeHandlers(server: FakeServer, deps: ChallengeHandlerDeps = {}): void {
  const data = CHALLENGE_FIXTURE;
  const state = server.slice<ChallengeState>('challenge', () => ({ sessions: {}, reviewed: {} }));
  const stats = learnerStats(server);
  const byId = new Map(data.vocabulary.map((v) => [v.vocabId, v]));

  const today = () => dayNumber(server.now());
  const todayType = (): ChallengeType => {
    if (server.isScenario(CHALLENGE_SCENARIOS.weeklyToday)) return 'weekly';
    if (server.isScenario(CHALLENGE_SCENARIOS.weeklyNotToday)) return 'daily';
    return weekday(today()) === 0 ? 'weekly' : 'daily';
  };
  const nextWeeklyDate = () => {
    if (todayType() === 'weekly') return isoOfDay(today());
    const ahead = (7 - weekday(today())) % 7 || 7;
    return isoOfDay(today() + ahead);
  };
  const noContent = () => server.isScenario(CHALLENGE_SCENARIOS.noContent) || server.isScenario('empty');
  const maxStars = (type: ChallengeType) => (type === 'weekly' ? 6 : 5);
  const sizeOf = deps.sizeOf ?? ((type: ChallengeType) => (type === 'weekly' ? data.settings.weeklySize : data.settings.dailySize));
  const keyOf = (userId: string, type: ChallengeType) => `${userId}:${isoOfDay(today())}:${type}`;
  const dueToday = (userId: string) => {
    if (server.isScenario(CHALLENGE_SCENARIOS.noDueCards)) return [];
    const done = new Set(state.get().reviewed[`${userId}:${isoOfDay(today())}`] ?? []);
    return data.due
      .filter((d) => !done.has(d.vocabId))
      .sort((a, b) => Number(b.needsReinforcement) - Number(a.needsReinforcement) || Number(b.weak) - Number(a.weak));
  };

  function generate(userId: string, type: ChallengeType): ChallengeSessionDto {
    const date = isoOfDay(today());
    const seed = fnv1a32(`${userId}:${date}:${type}`);
    const due = dueToday(userId);
    const dueIds = new Set(data.due.map((d) => d.vocabId));
    const pool = new Set(data.otherPool);
    const targets = composeChallenge({
      seed,
      size: sizeOf(type),
      mode: type,
      due: due.map((d) => ({ vocabId: d.vocabId, weak: d.weak || d.needsReinforcement })),
      otherPool: data.otherPool,
      newVocab: data.vocabulary.filter((v) => !dueIds.has(v.vocabId) && !pool.has(v.vocabId)).map((v) => v.vocabId),
    });
    // K9: Weekly không đủ từ khác nhau thì phát Daily.
    if (type === 'weekly' && distinctVocabCount(targets) < data.settings.weeklyMinWords) return generate(userId, 'daily');
    const items: ChallengeItemDto[] = generateItems(
      seed,
      targets.map((t) => ({ vocab: byId.get(t.vocabId)!, source: t.source })),
      data.vocabulary,
    ).map((q) => {
      const word = byId.get(q.vocabId)!;
      return {
        itemId: q.questionId,
        position: q.position,
        vocabId: q.vocabId,
        type: q.type,
        source: q.source as ChallengeItemDto['source'],
        prompt: q.prompt,
        options: q.options,
        hint: q.hint,
        answerLength: q.answerLength,
        audioUrl: q.audioUrl,
        correctAnswer: q.correctAnswer,
        word: {
          word: word.word,
          meaning: word.meaning,
          ipa: word.ipa,
          partOfSpeech: word.partOfSpeech,
          exampleSentence: word.exampleSentence,
          exampleMeaning: word.exampleMeaning,
        },
      };
    });
    return {
      sessionId: deterministicQuestionId(seed, 0),
      type,
      challengeDate: date,
      status: 'in_progress',
      starsEarned: null,
      correctCount: null,
      maxStars: maxStars(type),
      totalCount: items.length,
      items,
    };
  }

  /** Phiên hôm nay (BR-5: sinh tối đa một lần). */
  function sessionOf(userId: string, type: ChallengeType): Stored {
    const key = keyOf(userId, type);
    const existing = state.get().sessions[key];
    if (existing) return existing;
    const stored: Stored = { userId, session: generate(userId, type), result: null };
    state.set({ ...state.get(), sessions: { ...state.get().sessions, [key]: stored } });
    return stored;
  }

  function view(stored: Stored): ChallengeSessionDto {
    const forced = server.isScenario(CHALLENGE_SCENARIOS.completed) && !stored.result;
    const total = stored.session.totalCount;
    const forcedReview = reviewWordsOf(stored.session.items.slice(-2));
    const result = stored.result ?? (forced ? { correctCount: Math.max(total - 2, 0), starsEarned: 4, reviewWords: forcedReview } : null);
    return result
      ? { ...stored.session, status: 'completed', correctCount: result.correctCount, starsEarned: result.starsEarned, reviewWords: result.reviewWords }
      : { ...stored.session, reviewWords: null };
  }

  server.on('GET /practice/hub', (req) => {
    const userId = req.userId!;
    const type = todayType();
    const stored = state.get().sessions[keyOf(userId, type)];
    const session = stored ? view(stored) : null;
    const completedByScenario = server.isScenario(CHALLENGE_SCENARIOS.completed);
    const challenge: Schemas['TodayChallenge'] = {
      date: isoOfDay(today()),
      type,
      sessionId: session?.sessionId ?? null,
      status: session?.status === 'completed' || completedByScenario ? 'completed' : session ? 'in_progress' : 'not_started',
      // Chưa sinh phiên: đếm bằng cách sinh thử (cùng seed, không lưu) để khớp số câu lúc làm.
      questionCount: session?.totalCount ?? generate(userId, type).totalCount,
      answeredCount: session?.status === 'completed' ? session.totalCount : 0,
      starsEarned: session?.starsEarned ?? (completedByScenario ? 4 : null),
      maxStars: maxStars(type),
      nextWeeklyDate: nextWeeklyDate(),
    };
    return reply(200, { challenge, dueReviewCount: dueToday(userId).length });
  });

  server.on('GET /challenge/daily', (req) => {
    if (todayType() === 'weekly') return fail(409, 'WEEKLY_TODAY', { details: { date: isoOfDay(today()) } });
    if (noContent()) return fail(409, 'NO_CHALLENGE_CONTENT');
    return reply(200, view(sessionOf(req.userId!, 'daily')));
  });

  server.on('GET /challenge/weekly', (req) => {
    if (todayType() !== 'weekly') return fail(409, 'WEEKLY_NOT_TODAY', { details: { nextWeeklyDate: nextWeeklyDate() } });
    if (noContent()) return fail(409, 'NO_CHALLENGE_CONTENT');
    return reply(200, view(sessionOf(req.userId!, 'weekly')));
  });

  server.on('POST /challenge/{sessionId}/complete', (req) => {
    if (server.isScenario(CHALLENGE_SCENARIOS.submitFailed)) return fail(503, 'SERVICE_UNAVAILABLE');
    if (server.isScenario(CHALLENGE_SCENARIOS.expired)) return fail(404, 'CHALLENGE_NOT_FOUND');
    if (server.isScenario(CHALLENGE_SCENARIOS.incomplete)) return fail(422, 'CHALLENGE_INCOMPLETE', { details: { total: 12, unanswered: 1 } });
    const userId = req.userId!;
    const found = Object.entries(state.get().sessions).find(
      ([, s]) => s.userId === userId && s.session.sessionId === req.params.sessionId,
    );
    if (!found) return fail(404, 'CHALLENGE_NOT_FOUND');
    const [key, stored] = found;
    const body = req.body as Partial<Schemas['ChallengeCompleteRequest']> | undefined;
    if (!Array.isArray(body?.answers)) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'answers', message: 'required' }] });
    const { session } = stored;
    const answer = (dto: ChallengeResultLike, alreadyCompleted: boolean) =>
      reply(200, {
        sessionId: session.sessionId,
        type: session.type,
        correctCount: dto.correctCount,
        totalCount: session.totalCount,
        starsEarned: dto.starsEarned,
        maxStars: session.maxStars,
        currentStreak: stats.totals(userId).currentStreak,
        reviewCardsUpdated: alreadyCompleted ? 0 : dto.reviewCardsUpdated,
        newBadgeIds: [],
        unlockedTopicIds: [],
        alreadyCompleted,
        reviewWords: dto.reviewWords,
      });
    // Kịch bản `alreadyCompleted`: ngày này đã có kết quả (K10) nên phản hồi 409 kèm kết quả đã có.
    const conflict = (dto: ChallengeResultLike) =>
      fail(409, 'ALREADY_COMPLETED', { details: { starsEarned: dto.starsEarned, correctCount: dto.correctCount, totalCount: session.totalCount } });
    const respond = (dto: ChallengeResultLike, alreadyCompleted: boolean) =>
      server.isScenario(CHALLENGE_SCENARIOS.alreadyCompleted) ? conflict(dto) : answer(dto, alreadyCompleted);
    // K10: gửi lại phiên đã hoàn thành → kết quả đã lưu.
    if (stored.result) return respond(stored.result, true);

    const given = new Map(body.answers.map((a) => [a.itemId, a.answer ?? '']));
    const right = session.items.filter((item) => {
      const value = given.get(item.itemId) ?? '';
      const expected = item.correctAnswer ?? '';
      const typed = item.type === 'spelling' || item.type === 'fill_blank';
      return typed ? value.trim().toLowerCase() === expected.toLowerCase() : value === expected;
    });
    const starsEarned = starsForSession(
      { kind: `${session.type}_challenge`, correctCount: right.length, totalCount: session.totalCount },
      data.settings.starBands,
    );
    const reviewedIds = session.items.filter((i) => i.source !== 'new_vocab').map((i) => i.vocabId);
    const rightIds = new Set(right.map((i) => i.itemId));
    const result = {
      correctCount: right.length,
      starsEarned,
      reviewCardsUpdated: new Set(reviewedIds).size,
      reviewWords: reviewWordsOf(session.items.filter((i) => !rightIds.has(i.itemId))),
    };
    const reviewedKey = `${userId}:${session.challengeDate}`;
    state.set({
      sessions: { ...state.get().sessions, [key]: { ...stored, result } },
      reviewed: { ...state.get().reviewed, [reviewedKey]: [...(state.get().reviewed[reviewedKey] ?? []), ...reviewedIds] },
    });
    stats.record(userId, `${session.type}_challenge`, session.sessionId, starsEarned);
    // Với kịch bản `alreadyCompleted`, kết quả vẫn được ghi như khi nộp thành công; chỉ phản hồi là 409.
    return respond(result, false);
  });

  for (const [id, description] of [
    [CHALLENGE_SCENARIOS.noDueCards, 'Thử thách: không có thẻ đến hạn (toàn từ mới)'],
    [CHALLENGE_SCENARIOS.noContent, 'Thử thách: không có nội dung (NO_CHALLENGE_CONTENT)'],
    [CHALLENGE_SCENARIOS.submitFailed, 'Thử thách: nộp bài lỗi 503'],
    [CHALLENGE_SCENARIOS.completed, 'Thử thách: hôm nay đã làm xong'],
    [CHALLENGE_SCENARIOS.expired, 'Thử thách: phiên không còn trên server khi nộp (404 CHALLENGE_NOT_FOUND)'],
    [CHALLENGE_SCENARIOS.alreadyCompleted, 'Thử thách: ngày này đã có phiên khác hoàn thành khi nộp (409 ALREADY_COMPLETED)'],
    [CHALLENGE_SCENARIOS.incomplete, 'Thử thách: nộp thiếu câu (422 CHALLENGE_INCOMPLETE)'],
    [CHALLENGE_SCENARIOS.weeklyToday, 'Thử thách tuần: hôm nay là ngày Weekly'],
    [CHALLENGE_SCENARIOS.weeklyNotToday, 'Thử thách tuần: hôm nay không phải ngày Weekly'],
  ] as const) {
    server.defineScenario({ id, description });
  }
}

interface ChallengeResultLike {
  correctCount: number;
  starsEarned: number;
  reviewCardsUpdated: number;
  reviewWords: ReviewWordDto[];
}

/** API-60: từ của các câu sai, mỗi từ một lần theo thứ tự câu. */
function reviewWordsOf(items: ChallengeItemDto[]): ReviewWordDto[] {
  const seen = new Map<string, ReviewWordDto>();
  for (const i of items) if (!seen.has(i.vocabId)) seen.set(i.vocabId, { vocabId: i.vocabId, word: i.word.word, meaning: i.word.meaning });
  return [...seen.values()];
}
