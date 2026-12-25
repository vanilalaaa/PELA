import { fail, intParam, reply, stableStringify, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import { learnerStats } from '../../../../core/infrastructure/fakeServer/learnerStats';
import type { LearningModel } from '../../../../core/infrastructure/fakeServer/learningModel';
import type { CefrLevel } from '../../../../domain/types';
import { writingDraftModel } from '../../../writing/infrastructure/mock/writingDraftModel';
import { SYNC_TABLES, type SyncChanges, type SyncConfig, type SyncTableName } from '../../application/syncPullTypes';

/**
 * `GET /sync/pull` của server giả, hành vi như `SyncPullService` của backend (ADR 0014):
 * - Không `since` = lần đầu, kéo toàn bộ, `reset = false`. `since` không dùng được (lạ, của người khác, learner đã đổi cấp)
 *   → kéo toàn bộ với `reset = true`.
 * - Mọi bản ghi nằm trong `updated` (`created` luôn rỗng); bản ghi không còn trong phạm vi nằm trong `deleted`.
 * - `limit` 1–1000 (mặc định 500), ngoài khoảng → 422; `hasMore` khi còn thay đổi chưa gửi.
 * - `config` chỉ ở trang đầu của lần kéo đầu, khi reset, hoặc khi version đổi.
 * - Chưa có cấp CEFR → 409 `ONBOARDING_INCOMPLETE`.
 * Server giả nhớ "đã gửi gì" theo từng cursor rồi so với dữ liệu hiện tại, thay cho nhật ký thay đổi của backend.
 */

export const SYNC_PULL_MAX_LIMIT = 1000;
const DEFAULT_LIMIT = 500;
const CURSORS_PER_USER = 100;

/** Giá trị như `system_setting` của backend (V1, V13, V25). */
export const MOCK_SYNC_CONFIG: SyncConfig = {
  version: 'mock-1',
  values: {
    dailySizeByMinutes: { '5': 10, '10': 12, '20': 15, '30': 15 },
    weeklySizeByMinutes: { '5': 25, '10': 30, '20': 35, '30': 40 },
    dailyGoalMinutes: null,
    weeklyMinWords: 10,
    defaultEf: 2.5,
    efFloor: 1.3,
    weakGraduationEf: 2.18,
    weakErrorCount: 2,
    reinforceAfterIncorrect: 3,
    starBands: [
      { minPct: 100, stars: 5 },
      { minPct: 80, stars: 4 },
      { minPct: 60, stars: 3 },
      { minPct: 40, stars: 2 },
      { minPct: 20, stars: 1 },
    ],
    generatorVersion: 1,
  },
};

/**
 * Config của một learner giả: mục tiêu phút học lấy từ khảo sát onboarding, version đổi theo mục tiêu như `SyncConfigReader`
 * của backend (API-88).
 */
export function mockSyncConfigFor(dailyGoalMinutes: number | null): SyncConfig {
  return {
    version: `${MOCK_SYNC_CONFIG.version}:goal-${dailyGoalMinutes ?? 'none'}`,
    values: { ...MOCK_SYNC_CONFIG.values, dailyGoalMinutes: dailyGoalMinutes as SyncConfig['values']['dailyGoalMinutes'] },
  };
}

interface CursorState {
  userId: string;
  level: CefrLevel;
  configVersion: string;
  /** `bảng:id` → băm bản ghi đã gửi. */
  sent: Record<string, string>;
}

interface SyncState {
  seq: number;
  cursors: Record<string, CursorState>;
}

export interface SyncPullDeps {
  model: LearningModel;
  /** Cấp hiện tại; null = chưa xong onboarding. */
  learnerLevel: () => CefrLevel | null;
  config?: () => SyncConfig;
}

type Row = { id: string } & Record<string, unknown>;

const emptyChanges = (): SyncChanges =>
  Object.fromEntries(SYNC_TABLES.map((t) => [t, { created: [], updated: [], deleted: [] }])) as unknown as SyncChanges;

export function registerSyncPullHandlers(server: FakeServer, deps: SyncPullDeps): void {
  const state = server.slice<SyncState>('syncPull', () => ({ seq: 0, cursors: {} }));
  const stats = learnerStats(server);
  const configOf = deps.config ?? (() => MOCK_SYNC_CONFIG);
  const drafts = writingDraftModel(server);

  /** Dữ liệu trong phạm vi của learner lúc này, theo bảng. */
  function snapshot(userId: string, level: CefrLevel): Record<SyncTableName, Row[]> {
    const rows = Object.fromEntries(SYNC_TABLES.map((t) => [t, [] as Row[]])) as Record<SyncTableName, Row[]>;
    const createdAt = new Date(0).toISOString();
    for (const view of deps.model.levelView(userId, level, level)) {
      const { topic } = view;
      rows.topic.push({ id: topic.topicId, cefrLevel: topic.level, name: topic.name, orderIndex: topic.orderIndex, createdAt, updatedAt: createdAt });
      rows.topicProgress.push({
        id: topic.topicId,
        status: view.status,
        starsEarnedSinceLock: deps.model.starsEarnedSinceLock(userId, topic.topicId, level),
        unlockCycle: deps.model.write(userId).topics[topic.topicId]?.cycle ?? 1,
        lockedAt: null,
        unlockedAt: null,
        completedAt: null,
      });
      for (const { lesson, status, progress } of view.lessons) {
        rows.lesson.push({ id: lesson.lessonId, topicId: lesson.topicId, orderIndex: lesson.orderIndex, newWordCount: lesson.newWordCount });
        if (status !== 'locked' && status !== 'not_started') {
          rows.lessonProgress.push({
            id: lesson.lessonId,
            lessonId: lesson.lessonId,
            status,
            starsEarned: progress?.stars ?? null,
            correctCount: progress?.correct ?? null,
            totalCount: progress?.total ?? null,
            resumeState: null,
            completedAt: null,
          });
        }
        for (const w of deps.model.wordsOf(lesson.lessonId)) {
          rows.lessonVocab.push({ id: `${lesson.lessonId}:${w.vocabId}`, lessonId: lesson.lessonId, vocabId: w.vocabId, isNewWord: true });
          rows.vocabulary.push({
            id: w.vocabId,
            word: w.word,
            meaning: w.meaning,
            partOfSpeech: w.partOfSpeech,
            ipa: w.ipa,
            exampleSentence: w.exampleSentence,
            exampleMeaning: w.exampleMeaning,
            audioUrl: null,
            imageUrl: null,
            topic: topic.name,
            cefrLevel: topic.level,
            source: 'curated',
          });
        }
      }
    }
    const streak = stats.streak(userId);
    for (const d of drafts.list(userId)) rows.writingDraft.push({ ...d });
    rows.streak.push({
      id: userId,
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      restoresUsed: streak.restore.restoresUsed,
      restoresMonth: null,
      brokenStreak: null,
      brokenOn: null,
      lastActiveDate: streak.lastActiveDate,
    });
    return rows;
  }

  server.on('GET /sync/pull', (req) => {
    const userId = req.userId!;
    const limit = intParam(req.query, 'limit', DEFAULT_LIMIT);
    if (typeof limit !== 'number') return limit;
    if (limit < 1 || limit > SYNC_PULL_MAX_LIMIT) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'limit', message: `must be between 1 and ${SYNC_PULL_MAX_LIMIT}` }] });
    const level = deps.learnerLevel();
    if (!level) return fail(409, 'ONBOARDING_INCOMPLETE', { message: 'Learner has no CEFR level yet' });

    const since = req.query.get('since');
    const firstPull = !since;
    const known = since ? state.get().cursors[since] : undefined;
    const previous = known && known.userId === userId && known.level === level ? known : null;
    const config = configOf();

    const current = snapshot(userId, level);
    const sent = { ...(previous?.sent ?? {}) };
    const changes = emptyChanges();
    let budget = limit;
    let hasMore = false;
    for (const table of SYNC_TABLES) {
      const live = new Set<string>();
      for (const row of current[table]) {
        const key = `${table}:${row.id}`;
        if (live.has(key)) continue;
        live.add(key);
        const hash = stableStringify(row);
        if (sent[key] === hash) continue;
        if (budget === 0) {
          hasMore = true;
          continue;
        }
        (changes[table].updated as Row[]).push(row);
        sent[key] = hash;
        budget -= 1;
      }
      for (const key of Object.keys(sent)) {
        if (!key.startsWith(`${table}:`) || live.has(key)) continue;
        if (budget === 0) {
          hasMore = true;
          continue;
        }
        changes[table].deleted.push(key.slice(table.length + 1));
        delete sent[key];
        budget -= 1;
      }
    }

    const s = state.get();
    s.seq += 1;
    const cursor = `mock-cursor-${s.seq}`;
    s.cursors[cursor] = { userId, level, configVersion: config.version, sent };
    // Server thật đọc được cursor bất kỳ còn hạn (nhiều máy của cùng người); server giả giữ bấy nhiêu cursor gần nhất mỗi người.
    const mine = Object.keys(s.cursors).filter((id) => s.cursors[id]!.userId === userId);
    for (const id of mine.slice(0, Math.max(0, mine.length - CURSORS_PER_USER))) delete s.cursors[id];
    state.set(s);

    const sendConfig = !previous || previous.configVersion !== config.version;
    return reply(200, { cursor, hasMore, reset: !previous && !firstPull, config: sendConfig ? config : null, changes });
  });
}
