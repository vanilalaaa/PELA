import roadmapFixture from '@pela/fixtures/mock/roadmap.json';
import { clone, fixture, mockCall, useDevLearningVariant, type LearningVariant } from '../../../core/infrastructure/mock';
import type { KeyValueStore } from '../../../core/infrastructure/storage/keyValueStore';
import { readMockFinalTest, type MockFinalTestState } from '../../finalTest/infrastructure/MockFinalTestRepository';
import { mockCurrentLevel } from '../../level/infrastructure/MockLevelRepository';
import type { RoadmapRepository } from '../application/RoadmapRepository';
import type { Roadmap } from '../application/types';

const data = fixture<Roadmap>(roadmapFixture);

/** Biến thể dev: `finalTestLocked` — Topic 2 học xong, trượt Final Test lượt 3, đã kiếm 18 sao (BR-20). */
export function mockRoadmap(variant: LearningVariant, ft: MockFinalTestState | null = null): Roadmap {
  const r = clone(data);
  const t2 = r.topics[1];
  // Topic 2 học xong, chờ Final Test (biến thể dev hoặc đã có lượt thi trong mock Final Test).
  if (t2 && (variant === 'finalTestReady' || (ft && ft.attemptsUsed > 0))) {
    t2.lessons = t2.lessons.map((l) => ({ ...l, status: 'completed', progress: null, starsEarned: l.starsEarned || 3 }));
    t2.finalTest = { ...t2.finalTest, status: 'available', attemptsUsed: ft?.attemptsUsed ?? 0, attemptsAllowed: ft?.attemptsAllowed ?? 3 };
  }
  if (t2 && ft?.passed) {
    t2.status = 'completed';
    t2.finalTest = { ...t2.finalTest, status: 'passed' };
    const t3 = r.topics[2];
    if (t3) {
      t3.status = 'available';
      t3.lockReason = null;
      t3.lessons = t3.lessons.map((l, i) => ({ ...l, status: i === 0 ? 'not_started' : 'locked' }));
    }
  }
  if (t2 && ft?.locked) {
    t2.status = 'locked';
    t2.lockReason = 'final_test_failed';
    t2.finalTest = { ...t2.finalTest, status: 'locked', starsEarnedSinceLock: ft.starsEarnedSinceLock };
  }
  if (variant === 'finalTestLocked') {
    const t = r.topics[1];
    if (t) {
      t.status = 'locked';
      t.lockReason = 'final_test_failed';
      t.lessons = t.lessons.map((l) => ({ ...l, status: 'completed', starsEarned: l.starsEarned || 3 }));
      t.finalTest = { ...t.finalTest, status: 'locked', attemptsUsed: 3, starsEarnedSinceLock: 18 };
    }
  }
  return r;
}

export function createMockRoadmapRepository(store?: KeyValueStore): RoadmapRepository {
  return {
    getRoadmap: async () => {
      const ft = store ? await readMockFinalTest(store) : null;
      // Cấp theo mock đổi cấp; nội dung Topic dùng chung fixture (chỉ là mock).
      const level = store ? await mockCurrentLevel(store) : data.cefrLevel;
      const build = () => {
        const r = mockRoadmap(useDevLearningVariant.getState().variant, ft);
        return { ...r, cefrLevel: level, topics: r.topics.map((t) => ({ ...t, cefrLevel: level })) };
      };
      return mockCall(build, { cefrLevel: level, topics: [] });
    },
  };
}
