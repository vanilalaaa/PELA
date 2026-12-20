import type { CefrLevel } from '../../../domain/types';
import type { RoadmapDto, RoadmapTopicDto } from '../../../core/infrastructure/http/pendingContracts';
import type { Roadmap, RoadmapTopic } from '../application/types';

export const toRoadmapTopic = (dto: RoadmapTopicDto): RoadmapTopic => ({
  topicId: dto.topicId,
  cefrLevel: dto.level as CefrLevel,
  name: dto.name,
  orderIndex: dto.orderIndex,
  status: dto.status,
  lockReason: dto.lockReason ?? null,
  lessons: dto.lessons.map((l) => ({
    lessonId: l.lessonId,
    topicId: dto.topicId,
    orderIndex: l.orderIndex,
    newWordCount: l.newWordCount,
    progress:
      l.progressPassed !== null && l.progressPassed !== undefined && l.progressTotal !== null && l.progressTotal !== undefined
        ? { passed: l.progressPassed, total: l.progressTotal }
        : null,
    status: l.status,
    starsEarned: l.starsEarned ?? 0,
  })),
  finalTest: {
    status: dto.finalTest.status,
    questionCount: dto.finalTest.questionCount,
    attemptsUsed: dto.finalTest.attemptsUsed,
    attemptsAllowed: dto.finalTest.attemptsAllowed,
    starsEarnedSinceLock: dto.finalTest.starsEarnedSinceLock,
    starsRequiredToUnlock: dto.finalTest.starsRequiredToUnlock,
  },
});

/** `GET /roadmap` → `Roadmap` (cấp đang xem; Topic theo thứ tự server trả). */
export const toRoadmap = (dto: RoadmapDto): Roadmap => ({ cefrLevel: dto.level as CefrLevel, topics: dto.topics.map(toRoadmapTopic) });
