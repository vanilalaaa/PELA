import finalTestFixture from '@pela/fixtures/mock/finalTest.json';
import { clone, fixture, mockCall, useDevFinalTestOutcome } from '../../../core/infrastructure/mock';
import type { KeyValueStore } from '../../../core/infrastructure/storage/keyValueStore';
import { ApiRequestError } from '../../../core/infrastructure/http/ApiRequestError';
import type { FinalTestRepository } from '../application/FinalTestRepository';
import { FINAL_TEST_CONFLICT, type FinalTestQuestion, type FinalTestResult, type FinalTestStatus, type RecommendedLesson } from '../application/types';

interface BankQuestion extends FinalTestQuestion {
  correctAnswer: string;
}
interface Fixture {
  topic: { topicId: string; topicName: string; topicOrder: number; questionCount: number; passPercent: number; attemptsAllowed: number; starsRequiredToUnlock: number; wordsInTopic: number };
  nextTopic: { topicId: string; name: string; order: number };
  bank: BankQuestion[];
  lessonOfVocab: Record<string, { lessonId: string; title: string; order: number }>;
}

const data = fixture<Fixture>(finalTestFixture);
const KEY = 'mock.finalTest';

/** Trạng thái mock lưu giữa các lần mở app (như server). */
export interface MockFinalTestState {
  attemptsUsed: number;
  attemptsAllowed: number;
  locked: boolean;
  passed: boolean;
  unlockCycle: number;
  starsEarnedSinceLock: number;
  current: { attemptId: string; questionIds: string[] } | null;
  graded: string[];
  recommended: RecommendedLesson[];
}

export const INITIAL_FINAL_TEST: MockFinalTestState = {
  attemptsUsed: 0,
  attemptsAllowed: data.topic.attemptsAllowed,
  locked: false,
  passed: false,
  unlockCycle: 0,
  starsEarnedSinceLock: 0,
  current: null,
  graded: [],
  recommended: [],
};

export async function readMockFinalTest(store: KeyValueStore): Promise<MockFinalTestState> {
  try {
    const raw = await store.get(KEY);
    return raw ? { ...INITIAL_FINAL_TEST, ...(JSON.parse(raw) as MockFinalTestState) } : INITIAL_FINAL_TEST;
  } catch {
    return INITIAL_FINAL_TEST;
  }
}

export const resetMockFinalTest = (store: KeyValueStore) => store.remove(KEY);

const shuffle = <T,>(xs: readonly T[]) => [...xs].sort(() => Math.random() - 0.5);
const newId = () => `a3000000-0000-4000-8000-${String(Date.now()).slice(-12).padStart(12, '0')}`;
const typed = (q: BankQuestion) => q.type === 'fill_blank' || q.type === 'spelling';

/**
 * Mock Final Test (BR-20, UC-07): mỗi lượt trộn bộ câu mới; start khi có lượt dở trả lại đúng lượt đó; tự chấm từ
 * đáp án mẫu (chỉ có trong mock); lượt cuối trượt thì khoá. Mock dùng chung một Topic (Family) cho mọi topicId.
 */
export function createMockFinalTestRepository(store: KeyValueStore): FinalTestRepository {
  const write = (s: MockFinalTestState) => store.set(KEY, JSON.stringify(s));
  const statusOf = (s: MockFinalTestState, topicId: string): FinalTestStatus => ({
    topicId,
    topicName: data.topic.topicName,
    topicOrder: data.topic.topicOrder,
    questionCount: data.topic.questionCount,
    passPercent: data.topic.passPercent,
    unlockCycle: s.unlockCycle,
    attemptsUsed: s.attemptsUsed,
    attemptsAllowed: s.attemptsAllowed,
    locked: s.locked,
    starsEarnedSinceLock: s.starsEarnedSinceLock,
    starsRequiredToUnlock: data.topic.starsRequiredToUnlock,
    passed: s.passed,
    recommendedLessons: clone(s.recommended),
  });
  const publicQ = ({ correctAnswer: _c, ...q }: BankQuestion): FinalTestQuestion => q;

  return {
    getStatus: async (topicId) => {
      const s = await readMockFinalTest(store);
      return mockCall(() => statusOf(s, topicId), statusOf(s, topicId));
    },
    start: async (topicId) => {
      let s = await readMockFinalTest(store);
      if (!s.current) {
        if (s.locked || s.passed || s.attemptsUsed >= s.attemptsAllowed) {
          return mockCall(() => {
            throw new ApiRequestError(423, 'FINAL_TEST_LOCKED', 'Final Test locked (mock)');
          }, null as never);
        }
        s = { ...s, current: { attemptId: newId(), questionIds: shuffle(data.bank).map((q) => q.questionId) } };
        await write(s);
      }
      const cur = s.current!;
      const byId = new Map(data.bank.map((q) => [q.questionId, q]));
      const questions = cur.questionIds.map((id) => publicQ(clone(byId.get(id)!)));
      return mockCall(() => ({ attemptId: cur.attemptId, topicId, questions }), { attemptId: cur.attemptId, topicId, questions: [] });
    },
    submit: async (input) => {
      const s = await readMockFinalTest(store);
      if (!s.current || s.current.attemptId !== input.attemptId) {
        return mockCall(() => {
          throw new ApiRequestError(409, FINAL_TEST_CONFLICT, 'Attempt already graded (mock)');
        }, null as never);
      }
      const given = new Map(input.answers.map((a) => [a.questionId, a.answer]));
      const missed = data.bank.filter((q) => {
        const a = given.get(q.questionId);
        if (a === undefined) return true;
        return typed(q) ? a.trim().toLowerCase() !== q.correctAnswer.toLowerCase() : a !== q.correctAnswer;
      });
      const total = data.bank.length;
      const mode = useDevFinalTestOutcome.getState().mode;
      const correct = mode === 'pass' ? total : mode === 'fail' ? Math.floor(total * 0.7) : total - missed.length;
      const score = Math.round((correct / total) * 100);
      const passed = score >= data.topic.passPercent;
      const used = s.attemptsUsed + 1;
      const locked = !passed && used >= s.attemptsAllowed;
      // Bài nên ôn: bài chứa nhiều từ sai nhất trước (ép trượt mà không có câu sai thì lấy 2 bài đầu).
      const missedVocab = (missed.length ? missed : data.bank.slice(0, 6)).map((q) => q.vocabId);
      const counts = new Map<string, number>();
      for (const v of missedVocab) counts.set(v, (counts.get(v) ?? 0) + 1);
      const recommended: RecommendedLesson[] = passed
        ? []
        : [...counts.entries()]
            .map(([v, n]) => ({ ...data.lessonOfVocab[v]!, missedCount: n }))
            .sort((a, b) => b.missedCount - a.missedCount || a.order - b.order);
      const next: MockFinalTestState = {
        ...s,
        attemptsUsed: used,
        passed,
        locked,
        starsEarnedSinceLock: locked ? 18 : s.starsEarnedSinceLock,
        current: null,
        graded: [...s.graded, input.attemptId],
        recommended,
      };
      await write(next);
      const result: FinalTestResult = {
        attemptId: input.attemptId,
        topicId: input.topicId,
        attemptNumber: used,
        score,
        correctCount: correct,
        totalCount: total,
        passed,
        attemptedAt: new Date().toISOString(),
        status: statusOf(next, input.topicId),
        recommendedLessons: recommended,
        unlockedTopic: passed ? clone(data.nextTopic) : null,
        wordsAddedToReview: passed ? data.topic.wordsInTopic : 0,
      };
      return mockCall(() => result, result);
    },
  };
}
