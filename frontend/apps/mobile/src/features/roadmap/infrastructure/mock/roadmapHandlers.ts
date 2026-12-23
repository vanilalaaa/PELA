import type { Schemas } from '@pela/api-contract';
import type { CefrLevel } from '../../../../domain/types';
import { fail, reply, typeMismatch, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import {
  LEARNING_SCENARIOS,
  LEVELS,
  type LearningModel,
  type TopicView,
} from '../../../../core/infrastructure/fakeServer/learningModel';
import type { RoadmapTopicDto } from '../../../../core/infrastructure/http/contractTypes';

/**
 * `GET /roadmap` và `GET /roadmap/{topicId}` của server giả (UC-06, BR-20): topic và bài theo seed của backend, trạng thái
 * từ tiến độ người học trong `learningModel` (cùng nguồn với Home, Bài học và Final Test).
 */

export interface RoadmapHandlerDeps {
  /** Cấp hiện tại của người học; null = chưa xếp lớp. */
  learnerLevel: () => CefrLevel | null | Promise<CefrLevel | null>;
  model: LearningModel;
}

export function roadmapTopicDto(view: TopicView): RoadmapTopicDto {
  return {
    topicId: view.topic.topicId,
    level: view.topic.level,
    name: view.topic.name,
    orderIndex: view.topic.orderIndex,
    status: view.status,
    lockReason: view.lockReason,
    lessons: view.lessons.map(({ lesson, status, progress }) => ({
      lessonId: lesson.lessonId,
      orderIndex: lesson.orderIndex,
      newWordCount: lesson.newWordCount,
      status,
      starsEarned: progress?.stars ?? null,
      progressPassed: null,
      progressTotal: null,
    })),
    finalTest: view.finalTest,
  } satisfies RoadmapTopicDto;
}

export function registerRoadmapHandlers(server: FakeServer, deps: RoadmapHandlerDeps): void {
  const empty = () => server.isScenario(LEARNING_SCENARIOS.roadmapEmpty) || server.isScenario('empty');

  server.on('GET /roadmap', async (req) => {
    const current = await deps.learnerLevel();
    if (!current) return fail(409, 'ONBOARDING_INCOMPLETE');
    const asked = req.query.get('level');
    // Backend nhận `level` là enum Java (CefrLevel): giá trị lạ → 400 BAD_REQUEST.
    if (asked !== null && !LEVELS.includes(asked as CefrLevel)) return typeMismatch('level');
    const level = (asked as CefrLevel | null) ?? current;
    const topics = empty() ? [] : deps.model.levelView(req.userId!, level, current).map(roadmapTopicDto);
    return reply(200, { level, currentLevel: current, topics } satisfies { level: CefrLevel; currentLevel: CefrLevel; topics: Schemas['RoadmapTopic'][] });
  });

  server.on('GET /roadmap/{topicId}', async (req) => {
    const current = await deps.learnerLevel();
    if (!current) return fail(409, 'ONBOARDING_INCOMPLETE');
    const topic = deps.model.topicById(req.params.topicId!);
    if (!topic || empty()) return fail(404, 'TOPIC_NOT_FOUND');
    return reply(200, roadmapTopicDto(deps.model.topicView(req.userId!, topic.topicId, current)));
  });
}
