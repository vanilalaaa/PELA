import homeFixture from '@pela/fixtures/mock/home.json';
import { clone, fixture, mockCall, useDevLearningVariant, type LearningVariant } from '../../../core/infrastructure/mock';
import type { KeyValueStore } from '../../../core/infrastructure/storage/keyValueStore';
import { mockCurrentLevel } from '../../level/infrastructure/MockLevelRepository';
import type { HomeRepository } from '../application/HomeRepository';
import type { HomeSummary } from '../application/types';

const data = fixture<HomeSummary>(homeFixture);

/** Áp biến thể dev lên fixture (chỉ mock; server mới là nơi tính các số này). */
export function mockHomeSummary(variant: LearningVariant): HomeSummary {
  const s = clone(data);
  switch (variant) {
    case 'dailyResume':
      s.challenge = { ...s.challenge, status: 'in_progress', answeredCount: 4 };
      break;
    case 'dailyDone':
      s.challenge = { ...s.challenge, status: 'completed', answeredCount: s.challenge.questionCount, starsEarned: 4 };
      break;
    case 'weekly':
      s.challenge = { type: 'weekly', status: 'not_started', questionCount: 20, answeredCount: 0, starsEarned: null, maxStars: 6 };
      s.dueReviewCount = 0;
      s.skills = { ...s.skills, listening: { done: 0, total: 0 } };
      break;
    case 'finalTestLocked':
      s.continueLesson = null;
      break;
    default:
      break;
  }
  return s;
}

/** Rỗng: learner chưa có lộ trình (chưa có Topic nào được xuất bản). */
const EMPTY: HomeSummary = {
  ...clone(data),
  skills: { overall: { done: 0, total: 0 } },
  dueReviewCount: 0,
  continueLesson: null,
};

/** `earnedStars`: sao server giả đã chấm (chỉ Listening), cộng thêm vào tổng sao mẫu. */
export function createMockHomeRepository(store?: KeyValueStore, earnedStars?: () => Promise<number>): HomeRepository {
  return {
    getSummary: async () => {
      const level = store ? await mockCurrentLevel(store) : data.cefrLevel;
      const earned = earnedStars ? await earnedStars() : 0;
      return mockCall(
        () => {
          const summary = mockHomeSummary(useDevLearningVariant.getState().variant);
          return { ...summary, starTotal: summary.starTotal + earned, cefrLevel: level };
        },
        { ...EMPTY, cefrLevel: level },
      );
    },
  };
}
