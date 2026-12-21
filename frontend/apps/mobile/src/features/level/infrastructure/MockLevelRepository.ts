import levelFixture from '@pela/fixtures/mock/level.json';
import { clone, fixture, mockCall, readMockOnboarding, useDevFinalTestOutcome } from '../../../core/infrastructure/mock';
import { ApiRequestError } from '../../../core/infrastructure/http/ApiRequestError';
import type { KeyValueStore } from '../../../core/infrastructure/storage/keyValueStore';
import type { CefrLevel } from '../../../domain/types';
import type { LevelRepository } from '../application/LevelRepository';
import { COOLDOWN_ACTIVE, LEVEL_UP_CONFLICT, type LevelOverview, type LevelUpQuestion, type LevelUpTestConfig } from '../application/types';

interface BankQuestion extends LevelUpQuestion {
  correctAnswer: string;
}
const data = fixture<{ testConfig: LevelUpTestConfig; bank: BankQuestion[] }>(levelFixture);
const KEY = 'mock.level';
const ORDER: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const DAY = 24 * 60 * 60 * 1000;

export interface MockLevelState {
  currentLevel: CefrLevel | null;
  nextAttemptAt: string | null;
  current: { attemptId: string; targetLevel: CefrLevel; fromLevel: CefrLevel; questionIds: string[]; deadline: string } | null;
}
const INITIAL: MockLevelState = { currentLevel: null, nextAttemptAt: null, current: null };

export async function readMockLevel(store: KeyValueStore): Promise<MockLevelState> {
  try {
    const raw = await store.get(KEY);
    return raw ? { ...INITIAL, ...(JSON.parse(raw) as MockLevelState) } : INITIAL;
  } catch {
    return INITIAL;
  }
}
export const resetMockLevel = (store: KeyValueStore) => store.remove(KEY);

/** Cấp hiện tại của mock: đổi cấp gần nhất, không thì cấp sau onboarding, mặc định A2 (khớp learner 1 của seed, `AUTH_FIXTURE.me.cefrLevel`). */
export async function mockCurrentLevel(store: KeyValueStore): Promise<CefrLevel> {
  const s = await readMockLevel(store);
  if (s.currentLevel) return s.currentLevel;
  const ob = await readMockOnboarding(store).catch(() => null);
  return (ob?.cefrLevel as CefrLevel | null | undefined) ?? 'A2';
}

const shuffle = <T,>(xs: readonly T[]) => [...xs].sort(() => Math.random() - 0.5);

/**
 * Mock đổi cấp (UC-25, BR-28, AS-12). Đề: trộn câu từ vựng của cấp đích (fixture), không có câu ngữ pháp. Đang có
 * lượt dở thì start trả lại lượt đó; trong thời gian chờ → 409 COOLDOWN_ACTIVE. Chấm theo đáp án mẫu (chỉ trong
 * mock); kết quả ép đạt/trượt dùng chung bộ chọn Final Test ở DevUiKit. Email chứa "shorttest" rút thời gian còn 70 giây.
 */
export function createMockLevelRepository(store: KeyValueStore, getEmail: () => string | null = () => null): LevelRepository {
  const write = (s: MockLevelState) => store.set(KEY, JSON.stringify(s));
  const overviewOf = async (s: MockLevelState): Promise<LevelOverview> => {
    const cur = s.currentLevel ?? (await mockCurrentLevel(store));
    const i = ORDER.indexOf(cur);
    return {
      currentLevel: cur,
      options: ORDER.filter((l) => l !== cur).map((l) => ({ cefrLevel: l, direction: ORDER.indexOf(l) > i ? 'up' : 'down' })),
      testConfig: clone(data.testConfig),
      nextAttemptAt: s.nextAttemptAt,
      inProgress: s.current ? { attemptId: s.current.attemptId, targetLevel: s.current.targetLevel } : null,
      serverTime: new Date().toISOString(),
    };
  };
  const conflict = (code: string, details?: unknown) => {
    throw new ApiRequestError(409, code, code, details);
  };

  return {
    getOverview: async () => {
      const o = await overviewOf(await readMockLevel(store));
      return mockCall(() => o, o);
    },
    startLevelUpTest: async (target) => {
      let s = await readMockLevel(store);
      if (!s.current) {
        if (s.nextAttemptAt && Date.parse(s.nextAttemptAt) > Date.now()) {
          return mockCall(() => conflict(COOLDOWN_ACTIVE, { nextAttemptAt: s.nextAttemptAt }), null as never);
        }
        const from = await mockCurrentLevel(store);
        const minutes = (getEmail() ?? '').includes('shorttest') ? 70 / 60 : data.testConfig.durationMinutes;
        s = {
          ...s,
          current: {
            attemptId: `ac000000-0000-4000-8000-${String(Date.now()).slice(-12)}`,
            targetLevel: target,
            fromLevel: from,
            questionIds: shuffle(data.bank).slice(0, data.testConfig.questionCount).map((q) => q.questionId),
            deadline: new Date(Date.now() + minutes * 60_000).toISOString(),
          },
        };
        await write(s);
      }
      const cur = s.current!;
      const byId = new Map(data.bank.map((q) => [q.questionId, q]));
      const questions = cur.questionIds.map((id) => {
        const { correctAnswer: _c, ...q } = clone(byId.get(id)!);
        return q;
      });
      const test = { attemptId: cur.attemptId, fromLevel: cur.fromLevel, targetLevel: cur.targetLevel, questions, deadline: cur.deadline, serverTime: new Date().toISOString() };
      return mockCall(() => test, test);
    },
    submitLevelUpTest: async (attemptId, answers) => {
      const s = await readMockLevel(store);
      if (!s.current || s.current.attemptId !== attemptId) return mockCall(() => conflict(LEVEL_UP_CONFLICT), null as never);
      const cur = s.current;
      const given = new Map(answers.map((a) => [a.questionId, a.answer]));
      const qs = cur.questionIds.map((id) => data.bank.find((q) => q.questionId === id)!);
      const graded = qs.filter((q) => given.get(q.questionId) === q.correctAnswer).length;
      const total = qs.length;
      const mode = useDevFinalTestOutcome.getState().mode;
      const correct = mode === 'pass' ? total : mode === 'fail' ? Math.floor(total * 0.6) : graded;
      const score = Math.round((correct / total) * 100);
      const passed = score >= data.testConfig.passPercent;
      const nextAttemptAt = passed ? null : new Date(Date.now() + data.testConfig.retryWaitDays * DAY).toISOString();
      await write({ currentLevel: passed ? cur.targetLevel : cur.fromLevel, nextAttemptAt, current: null });
      const r = {
        attemptId,
        fromLevel: cur.fromLevel,
        targetLevel: cur.targetLevel,
        score,
        correctCount: correct,
        totalCount: total,
        passPercent: data.testConfig.passPercent,
        passed,
        newLevel: passed ? cur.targetLevel : cur.fromLevel,
        nextAttemptAt,
      };
      return mockCall(() => r, r);
    },
    moveDown: async (target) => {
      const s = await readMockLevel(store);
      const next = { ...s, currentLevel: target };
      await write(next);
      const o = await overviewOf(next);
      return mockCall(() => o, o);
    },
  };
}
