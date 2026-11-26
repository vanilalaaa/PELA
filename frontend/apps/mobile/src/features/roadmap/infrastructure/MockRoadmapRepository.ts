import roadmapFixture from '@pela/fixtures/mock/roadmap.json';
import { clone, fixture, mockCall, useDevLearningVariant, type LearningVariant } from '../../../core/infrastructure/mock';
import type { RoadmapRepository } from '../application/RoadmapRepository';
import type { Roadmap } from '../application/types';

const data = fixture<Roadmap>(roadmapFixture);

/** Biến thể dev: `finalTestLocked` — Topic 2 học xong, trượt Final Test lượt 3, đã kiếm 18 sao (BR-20). */
export function mockRoadmap(variant: LearningVariant): Roadmap {
  const r = clone(data);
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

export function createMockRoadmapRepository(): RoadmapRepository {
  return {
    getRoadmap: () =>
      mockCall(() => mockRoadmap(useDevLearningVariant.getState().variant), { cefrLevel: data.cefrLevel, topics: [] }),
  };
}
