import type { Schemas } from '@pela/api-contract';
import {
  deterministicQuestionId,
  fnv1a32,
  generateItems,
  type GeneratedItem,
  type StarBands,
  type VocabItemInput,
} from '@pela/domain';
import learningFixture from '@pela/fixtures/mock/learning.json';
import roadmapTopics from '@pela/fixtures/mock/roadmap-topics.json';
import type { CefrLevel } from '../../../domain/types';
import type { FakeServer } from './createFakeServer';
import { learnerStats } from './learnerStats';

/**
 * Mô hình học chung của server giả cho Home, Lộ trình, Bài học và Final Test (UC-06, UC-07, BR-20, BR-36): topic và bài
 * theo seed `db/seed/R__dev_seed.sql`, tiến độ từng người học, Final Test theo chu kỳ mở khóa. Mọi handler đọc và ghi
 * qua đây nên các màn luôn khớp nhau (một nguồn thay cho các import chéo của mock cũ).
 */

export const LEVELS: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/** `system_setting` của seed (V1, V13): số câu, điểm đạt, số lượt, sao mở khóa, số lần sai tối đa mỗi câu. */
export const LEARNING_SETTINGS = {
  finalTestQuestionCount: 20,
  finalTestPassPercent: 80,
  finalTestMaxAttempts: 3,
  finalTestUnlockStars: 30,
  finalTestMinutes: 15,
  maxIncorrectAttempts: 3,
  starBands: [20, 40, 60, 80, 100] as StarBands,
} as const;

export const LEARNING_SCENARIOS = {
  roadmapEmpty: 'roadmap.empty',
  homeNoChallenge: 'home.noChallenge',
  finalTestReady: 'finalTest.ready',
  finalTestLastAttempt: 'finalTest.lastAttempt',
  finalTestLocked: 'finalTest.locked',
  finalTestUnavailable: 'finalTest.unavailable',
  finalTestPass: 'finalTest.pass',
  finalTestFail: 'finalTest.fail',
  finalTestNoAudio: 'finalTest.noAudio',
  lessonIncomplete: 'lesson.incomplete',
  lessonSessionExpired: 'lesson.sessionExpired',
} as const;

export const LEARNING_SCENARIO_DESCRIPTIONS: Record<string, string> = {
  [LEARNING_SCENARIOS.roadmapEmpty]: 'Lộ trình: cấp hiện tại chưa có Topic',
  [LEARNING_SCENARIOS.homeNoChallenge]: 'Trang chủ: không có thử thách hôm nay',
  [LEARNING_SCENARIOS.finalTestReady]: 'Final Test: Topic hiện tại đã học xong, chưa thi lượt nào',
  [LEARNING_SCENARIOS.finalTestLastAttempt]: 'Final Test: đã trượt một lượt (70%), còn 2 lượt',
  [LEARNING_SCENARIOS.finalTestLocked]: 'Final Test: hết 3 lượt, đã khóa (18/30 sao để mở)',
  [LEARNING_SCENARIOS.finalTestPass]: 'Final Test: ép kết quả chấm là đạt (18/20, 90%)',
  [LEARNING_SCENARIOS.finalTestFail]: 'Final Test: ép kết quả chấm là trượt (14/20, 70%)',
  [LEARNING_SCENARIOS.finalTestNoAudio]: 'Final Test: câu nghe không có audioUrl (API-63, backend chưa trả âm thanh)',
  [LEARNING_SCENARIOS.finalTestUnavailable]: 'Final Test: không bắt đầu được (503 FINAL_TEST_UNAVAILABLE)',
  [LEARNING_SCENARIOS.lessonIncomplete]: 'Bài học: nộp thiếu câu (422 LESSON_INCOMPLETE)',
  [LEARNING_SCENARIOS.lessonSessionExpired]: 'Bài học: nộp quá hạn offline (422 OFFLINE_SESSION_EXPIRED)',
};

interface SeedLesson {
  lessonId: string;
  topicId: string;
  orderIndex: number;
  newWordCount: number;
}

interface SeedWord {
  lessonId: string;
  vocabId: string;
  word: string;
  partOfSpeech: string;
  ipa: string;
  meaning: string;
  exampleSentence: string;
  exampleMeaning: string;
}

interface SeedTopic {
  topicId: string;
  level: CefrLevel;
  name: string;
  orderIndex: number;
}

const FIXTURE = learningFixture as unknown as { lessons: SeedLesson[]; vocabulary: SeedWord[] };
const TOPICS = (roadmapTopics as { topics: SeedTopic[] }).topics;

/** Learner 1 của seed (A2): đã xong Topic Travel. */
export const SEED_LEARNER_ID = 'de5e0000-0000-4000-8000-000000000001';

export interface FinalTestQuestionRec {
  questionId: string;
  position: number;
  vocabId: string;
  type: string;
  prompt: string;
  options: string[];
  hint: string | null;
  answerLength: number | null;
  audioUrl: string | null;
  correctAnswer: string;
}

export interface AttemptRec {
  attemptId: string;
  cycle: number;
  number: number;
  status: 'in_progress' | 'submitted';
  startedAt: number;
  deadlineAt: number;
  submittedAt?: number;
  questions: FinalTestQuestionRec[];
  /** Băm đáp án đã nộp, để gửi lại cùng nội dung trả đúng kết quả cũ. */
  answersHash?: string;
  score?: number;
  correctCount?: number;
  passed?: boolean;
  missedByLesson?: Record<string, number>;
  /** Phản hồi đã trả khi nộp (gửi lại cùng nội dung trả đúng bản này). */
  result?: Record<string, unknown>;
}

export interface TopicProgress {
  cycle: number;
  passed: boolean;
  /** Tổng sao lúc khóa trừ sao đã kiếm từ khi khóa; null = chưa khóa. */
  lockBase: number | null;
  attempts: AttemptRec[];
}

export interface LessonProgress {
  stars: number;
  correct: number;
  total: number;
}

export interface UserLearning {
  lessons: Record<string, LessonProgress>;
  topics: Record<string, TopicProgress>;
  /** Lượt học đã nộp theo sessionId: kết quả và băm body, để gửi lại an toàn (BR-23). */
  sessions: Record<string, { hash: string; result: Record<string, unknown> }>;
}

interface LearningState {
  users: Record<string, UserLearning>;
}

type LessonStatus = Schemas['RoadmapLesson']['status'];
type TopicStatus = Schemas['RoadmapTopic']['status'];
type FinalTestInfo = Schemas['RoadmapTopic']['finalTest'] & { passPercent: number };

export interface TopicView {
  topic: SeedTopic;
  status: TopicStatus;
  lockReason: Schemas['RoadmapTopic']['lockReason'];
  lessons: { lesson: SeedLesson; status: LessonStatus; progress: LessonProgress | null }[];
  finalTest: FinalTestInfo;
}

const ENGLISH_AUDIO = (word: string) => `mock://audio/${word.toLowerCase().replace(/[^a-z]+/g, '-')}`;

const topicOf = (topicId: string) => TOPICS.find((t) => t.topicId === topicId);
const lessonsOfTopic = (topicId: string) => FIXTURE.lessons.filter((l) => l.topicId === topicId).sort((a, b) => a.orderIndex - b.orderIndex);
const wordsOfLesson = (lessonId: string) => FIXTURE.vocabulary.filter((w) => w.lessonId === lessonId);
const attemptsAllowedOf = (cycle: number) => (cycle <= 1 ? LEARNING_SETTINGS.finalTestMaxAttempts : 1);

export interface LearningModel {
  levelTopics(level: CefrLevel): SeedTopic[];
  lessonById(lessonId: string): SeedLesson | undefined;
  topicById(topicId: string): SeedTopic | undefined;
  wordsOf(lessonId: string): SeedWord[];
  wordsOfTopic(topicId: string): SeedWord[];
  /** Dữ liệu người học có áp kịch bản dev; chỉ để đọc. */
  view(userId: string, currentLevel: CefrLevel): UserLearning;
  /** Dữ liệu thật để ghi. */
  write(userId: string): UserLearning;
  save(): void;
  topicView(userId: string, topicId: string, currentLevel: CefrLevel): TopicView;
  levelView(userId: string, level: CefrLevel, currentLevel: CefrLevel): TopicView[];
  /** Topic đang học của cấp hiện tại (Topic đầu tiên chưa đạt Final Test và đã mở). */
  currentTopic(userId: string, currentLevel: CefrLevel): TopicView | null;
  lessonItems(lessonId: string): LessonContent;
  finalTestQuestions(userId: string, topicId: string, cycle: number, attemptNumber: number): FinalTestQuestionRec[];
  /**
   * Đề Placement và Level-Up (UC-03, UC-25): `count` câu sinh theo luật (không AI) từ từ vựng các Topic của `level`. Seed chỉ có
   * nội dung tới B1; cấp cao hơn dùng nội dung của cấp gần nhất còn có từ (server thật trả 503 PLACEMENT_UNAVAILABLE / LEVEL_UP_UNAVAILABLE).
   */
  assessmentItems(level: CefrLevel, seedKey: string, count: number): GeneratedItem[];
  starsEarnedSinceLock(userId: string, topicId: string, currentLevel: CefrLevel): number;
}

export interface LessonContent {
  vocab: VocabItemInput[];
  cards: { itemId: string; word: SeedWord }[];
  questions: GeneratedItem[];
  /** Thứ tự phát: thẻ từ mới xen câu hỏi (Lesson.Practice.Content). */
  order: ({ kind: 'card'; index: number } | { kind: 'question'; index: number })[];
}

export function learningModel(server: FakeServer): LearningModel {
  const state = server.slice<LearningState>('learning', () => ({ users: {} }));
  const stats = learnerStats(server);

  const vocabInput = (w: SeedWord, topic: SeedTopic): VocabItemInput => ({
    vocabId: w.vocabId,
    word: w.word,
    meaning: w.meaning,
    exampleSentence: w.exampleSentence,
    audioUrl: ENGLISH_AUDIO(w.word),
    topic: topic.name,
    cefrLevel: topic.level,
  });

  const seedUser = (userId: string): UserLearning => {
    const user: UserLearning = { lessons: {}, topics: {}, sessions: {} };
    if (userId === SEED_LEARNER_ID) {
      const travel = TOPICS.find((t) => t.level === 'A2' && t.orderIndex === 1)!;
      for (const l of lessonsOfTopic(travel.topicId)) user.lessons[l.lessonId] = { stars: 3 + (l.orderIndex % 3), correct: 8 + (l.orderIndex % 3), total: 10 };
      user.topics[travel.topicId] = { cycle: 1, passed: true, lockBase: null, attempts: [] };
    }
    return user;
  };

  const write = (userId: string): UserLearning => {
    const all = state.get().users;
    if (!all[userId]) all[userId] = seedUser(userId);
    return all[userId]!;
  };

  const topicProgress = (user: UserLearning, topicId: string): TopicProgress => (user.topics[topicId] ??= { cycle: 1, passed: false, lockBase: null, attempts: [] });

  const levelTopics = (level: CefrLevel) => TOPICS.filter((t) => t.level === level).sort((a, b) => a.orderIndex - b.orderIndex);

  const deepClone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

  /** Bản sao có áp kịch bản `finalTest.*` lên Topic đang học. */
  function viewOf(userId: string, currentLevel: CefrLevel): UserLearning {
    const real = write(userId);
    const ready = server.isScenario(LEARNING_SCENARIOS.finalTestReady);
    const last = server.isScenario(LEARNING_SCENARIOS.finalTestLastAttempt);
    const locked = server.isScenario(LEARNING_SCENARIOS.finalTestLocked);
    if (!ready && !last && !locked) return real;
    const user = deepClone(real);
    const target = pickCurrentTopic(user, currentLevel);
    if (!target) return real;
    for (const l of lessonsOfTopic(target.topicId)) user.lessons[l.lessonId] ??= { stars: 3, correct: 8, total: 10 };
    const progress = topicProgress(user, target.topicId);
    const failed = (number: number, score: number): AttemptRec => ({
      attemptId: `fa000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
      cycle: 1,
      number,
      status: 'submitted',
      startedAt: server.now() - 3_600_000,
      deadlineAt: server.now() - 3_000_000,
      submittedAt: server.now() - 3_300_000,
      questions: [],
      score,
      correctCount: Math.round((score * LEARNING_SETTINGS.finalTestQuestionCount) / 100),
      passed: false,
      missedByLesson: Object.fromEntries(lessonsOfTopic(target.topicId).map((l, i) => [l.lessonId, i === 0 ? 3 : i === 1 ? 1 : 0])),
    });
    if (locked) {
      progress.attempts = [failed(1, 55), failed(2, 65), failed(3, 70)];
      progress.lockBase = stats.totals(userId).starTotal - 18;
    } else if (last && progress.attempts.length === 0) {
      progress.attempts = [failed(1, 70)];
    }
    return user;
  }

  function pickCurrentTopic(user: UserLearning, level: CefrLevel): SeedTopic | null {
    for (const t of levelTopics(level)) {
      if (topicProgress(user, t.topicId).passed) continue;
      const prev = levelTopics(level).find((p) => p.orderIndex === t.orderIndex - 1);
      if (prev && !topicProgress(user, prev.topicId).passed) return null;
      return t;
    }
    return null;
  }

  function starsSince(userId: string, user: UserLearning, topicId: string): number {
    const base = topicProgress(user, topicId).lockBase;
    if (base === null) return 0;
    return Math.max(stats.totals(userId).starTotal - base, 0);
  }

  function buildTopicView(userId: string, user: UserLearning, topic: SeedTopic, currentLevel: CefrLevel): TopicView {
    const progress = topicProgress(user, topic.topicId);
    const siblings = levelTopics(topic.level);
    const prev = siblings.find((p) => p.orderIndex === topic.orderIndex - 1);
    const levelIndex = LEVELS.indexOf(topic.level);
    const currentIndex = LEVELS.indexOf(currentLevel);
    const levelLocked = levelIndex > currentIndex;
    const belowCurrent = levelIndex < currentIndex;
    const previousDone = belowCurrent || !prev || topicProgress(user, prev.topicId).passed;
    const lessons = lessonsOfTopic(topic.topicId);
    const lessonStates = lessons.map((lesson, i) => {
      const done = belowCurrent ? { stars: 3, correct: 8, total: 10 } : (user.lessons[lesson.lessonId] ?? null);
      const before = lessons[i - 1];
      const open = !levelLocked && previousDone && (!before || Boolean(belowCurrent || user.lessons[before.lessonId]));
      const status: LessonStatus = done ? 'completed' : open ? 'not_started' : 'locked';
      return { lesson, status, progress: done };
    });
    const allDone = lessonStates.every((l) => l.status === 'completed');
    const cycleAttempts = progress.attempts.filter((a) => a.cycle === progress.cycle);
    const used = cycleAttempts.length;
    const allowed = attemptsAllowedOf(progress.cycle);
    const passed = belowCurrent || progress.passed;
    const ftLocked = !passed && used >= allowed && cycleAttempts.every((a) => a.status === 'submitted');
    let lockReason: Schemas['RoadmapTopic']['finalTest']['lockReason'] = null;
    let ftStatus: Schemas['RoadmapTopic']['finalTest']['status'] = 'available';
    if (passed) ftStatus = 'passed';
    else if (levelLocked) [ftStatus, lockReason] = ['locked', 'level_locked'];
    else if (!previousDone) [ftStatus, lockReason] = ['locked', 'previous_topic'];
    else if (ftLocked) [ftStatus, lockReason] = ['locked', 'final_test_failed'];
    else if (!allDone) [ftStatus, lockReason] = ['locked', 'lessons_incomplete'];

    let status: TopicStatus;
    let topicLock: TopicView['lockReason'] = null;
    if (passed) status = 'completed';
    else if (levelLocked) [status, topicLock] = ['locked', 'level_locked'];
    else if (!previousDone) [status, topicLock] = ['locked', 'previous_topic'];
    else if (ftLocked) [status, topicLock] = ['locked', 'final_test_failed'];
    else status = lessonStates.some((l) => l.status === 'completed') || used > 0 ? 'in_progress' : 'available';

    return {
      topic,
      status,
      lockReason: topicLock,
      lessons: lessonStates,
      finalTest: {
        status: ftStatus,
        lockReason,
        unlockCycle: progress.cycle,
        attemptsUsed: used,
        attemptsAllowed: allowed,
        questionCount: LEARNING_SETTINGS.finalTestQuestionCount,
        starsEarnedSinceLock: Math.min(starsSince(userId, user, topic.topicId), LEARNING_SETTINGS.finalTestUnlockStars),
        starsRequiredToUnlock: LEARNING_SETTINGS.finalTestUnlockStars,
        passPercent: LEARNING_SETTINGS.finalTestPassPercent,
      },
    };
  }

  /** Đủ sao từ khi khóa thì mở thêm 1 lượt (chu kỳ mới, BR-20, AS-5). Gọi trước khi đọc trạng thái. */
  function unlockIfEarned(userId: string, user: UserLearning): void {
    for (const [topicId, progress] of Object.entries(user.topics)) {
      if (progress.lockBase === null || progress.passed) continue;
      if (starsSince(userId, user, topicId) >= LEARNING_SETTINGS.finalTestUnlockStars) {
        progress.cycle += 1;
        progress.lockBase = null;
      }
    }
  }

  const model: LearningModel = {
    levelTopics,
    lessonById: (id) => FIXTURE.lessons.find((l) => l.lessonId === id),
    topicById: topicOf,
    wordsOf: wordsOfLesson,
    wordsOfTopic: (topicId) => lessonsOfTopic(topicId).flatMap((l) => wordsOfLesson(l.lessonId)),
    view: viewOf,
    write,
    save: () => state.set(state.get()),
    topicView(userId, topicId, currentLevel) {
      unlockIfEarned(userId, write(userId));
      return buildTopicView(userId, viewOf(userId, currentLevel), topicOf(topicId)!, currentLevel);
    },
    levelView(userId, level, currentLevel) {
      unlockIfEarned(userId, write(userId));
      const user = viewOf(userId, currentLevel);
      return levelTopics(level).map((t) => buildTopicView(userId, user, t, currentLevel));
    },
    currentTopic(userId, currentLevel) {
      unlockIfEarned(userId, write(userId));
      const user = viewOf(userId, currentLevel);
      const t = pickCurrentTopic(user, currentLevel);
      return t ? buildTopicView(userId, user, t, currentLevel) : null;
    },
    starsEarnedSinceLock: (userId, topicId, currentLevel) => starsSince(userId, viewOf(userId, currentLevel), topicId),

    lessonItems(lessonId) {
      const lesson = model.lessonById(lessonId)!;
      const topic = topicOf(lesson.topicId)!;
      const words = wordsOfLesson(lessonId);
      const topicWords = model.wordsOfTopic(lesson.topicId);
      const vocab = words.map((w) => vocabInput(w, topic));
      const seed = fnv1a32(lessonId);
      const questions = generateItems(
        seed,
        vocab.map((v) => ({ vocab: v, source: 'new_vocab' })),
        topicWords.map((w) => vocabInput(w, topic)),
      );
      const cardSeed = fnv1a32(`${lessonId}:card`);
      const cards = words.map((word, i) => ({ itemId: deterministicQuestionId(cardSeed, i + 1), word }));
      // Hai thẻ rồi tới câu hỏi của hai từ đó.
      const order: LessonContent['order'] = [];
      for (let i = 0; i < words.length; i += 2) {
        for (let j = i; j < Math.min(i + 2, words.length); j++) order.push({ kind: 'card', index: j });
        for (let j = i; j < Math.min(i + 2, words.length); j++) order.push({ kind: 'question', index: j });
      }
      return { vocab, cards, questions, order };
    },

    assessmentItems(level, seedKey, count) {
      type Entry = { word: SeedWord; topic: SeedTopic };
      let pool: Entry[] = [];
      for (let i = LEVELS.indexOf(level); i >= 0 && pool.length === 0; i--) {
        pool = model.levelTopics(LEVELS[i]!).flatMap((topic) => model.wordsOfTopic(topic.topicId).map((word) => ({ word, topic })));
      }
      const seed = fnv1a32(seedKey);
      const picked = [...pool]
        .sort((a, b) => fnv1a32(`${seed}:${a.word.vocabId}`) - fnv1a32(`${seed}:${b.word.vocabId}`))
        .slice(0, Math.min(count, pool.length));
      return generateItems(
        seed,
        picked.map((e) => ({ vocab: vocabInput(e.word, e.topic), source: 'assessment' })),
        pool.map((e) => vocabInput(e.word, e.topic)),
        { allowedTypes: ['mcq', 'fill_blank'], allowedMcqDirections: ['word_to_meaning'] },
      );
    },

    finalTestQuestions(userId, topicId, cycle, attemptNumber) {
      const topic = topicOf(topicId)!;
      const words = model.wordsOfTopic(topicId);
      const seed = fnv1a32(`${userId}:${topicId}:${cycle}:${attemptNumber}`);
      // Mô phỏng backend: Final Test sinh đề bằng GeneratorConfig.defaults() nên CÓ câu dạng nghe (API-63).
      const picked = [...words]
        .sort((a, b) => fnv1a32(`${seed}:${a.vocabId}`) - fnv1a32(`${seed}:${b.vocabId}`))
        .slice(0, Math.min(LEARNING_SETTINGS.finalTestQuestionCount, words.length));
      const items = generateItems(
        seed,
        picked.map((w) => ({ vocab: vocabInput(w, topic), source: 'final_test' })),
        words.map((w) => vocabInput(w, topic)),
      );
      return items.map((q) => ({
        questionId: q.questionId,
        position: q.position,
        vocabId: q.vocabId,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        hint: q.hint,
        answerLength: q.answerLength,
        audioUrl: q.audioUrl,
        correctAnswer: q.correctAnswer,
      }));
    },
  };
  return model;
}

export function defineLearningScenarios(server: FakeServer): void {
  for (const [id, description] of Object.entries(LEARNING_SCENARIO_DESCRIPTIONS)) server.defineScenario({ id, description });
}
