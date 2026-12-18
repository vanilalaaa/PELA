import lessonFixture from '@pela/fixtures/mock/lesson.json';
import { starsForSession, starsToAward } from '@pela/domain';
import { clone, fixture, mockCall } from '../../../core/infrastructure/mock';
import { ApiRequestError } from '../../../core/infrastructure/http/ApiRequestError';
import type { LearnerStatsPort } from '../../../core/application/learnerStatsPort';
import type { KeyValueStore } from '../../../core/infrastructure/storage/keyValueStore';
import type { LessonRepository } from '../application/LessonRepository';
import type { LessonContent, LessonQuestionItem, LessonResult } from '../application/types';

const data = fixture<{ lesson: LessonContent }>(lessonFixture);
const BEST_KEY = 'mock.lesson.best';

/**
 * Mock Lesson: mọi bài dùng chung nội dung fixture. `submit` chấm lại từ đáp án thô như server (lần thử đầu của
 * từng câu, BR-16) và chỉ cộng phần tăng so với sao tốt nhất đã lưu (BR-36). Chỉ là mock.
 */
export function createMockLessonRepository(
  store: KeyValueStore,
  stats?: LearnerStatsPort,
  incomplete: () => boolean = () => false,
): LessonRepository {
  const readBest = async (): Promise<Record<string, number>> => {
    try {
      return JSON.parse((await store.get(BEST_KEY)) ?? '{}') as Record<string, number>;
    } catch {
      return {};
    }
  };
  return {
    getLesson: async (lessonId) => {
      const best = await readBest();
      return mockCall(
        () => ({ ...clone(data.lesson), lessonId, bestStars: best[lessonId] ?? null }),
        { ...clone(data.lesson), lessonId, items: [], bestStars: null },
      );
    },
    submit: async (input) => {
      // Kịch bản dev: server thấy còn câu chưa qua (như backend thật), không ghi gì.
      if (incomplete()) throw new ApiRequestError(422, 'LESSON_INCOMPLETE', 'LESSON_INCOMPLETE', { total: 6, unresolved: 1 });
      const best = await readBest();
      const result = await mockCall<LessonResult>(() => {
        const qs = data.lesson.items.filter((i): i is LessonQuestionItem => i.kind === 'question');
        const correct = qs.filter((q) => {
          const first = input.answers.find((a) => a.questionId === q.itemId && a.attemptNo === 1);
          if (!first) return false;
          const typed = q.type === 'fill_blank' || q.type === 'spelling';
          return typed ? first.answer.trim().toLowerCase() === q.correctAnswer.toLowerCase() : first.answer === q.correctAnswer;
        }).length;
        const stars = starsForSession({ kind: 'lesson', correctCount: correct, totalCount: qs.length }, data.lesson.starBands);
        return {
          lessonId: input.lessonId,
          correctCount: correct,
          totalCount: qs.length,
          starsEarned: stars,
          starsAdded: starsToAward(best[input.lessonId] ?? null, stars),
        };
      }, { lessonId: input.lessonId, correctCount: 0, totalCount: 0, starsEarned: 0, starsAdded: 0 });
      if (result.starsEarned > (best[input.lessonId] ?? -1)) {
        await store.set(BEST_KEY, JSON.stringify({ ...best, [input.lessonId]: result.starsEarned }));
      }
      // Chỉ phiên đã chấm được mới tính sao và ngày học (BR-11, BR-36).
      if (result.totalCount > 0) await stats?.record('lesson', input.sessionId, result.starsAdded);
      return result;
    },
  };
}
