import type { Schemas } from '@pela/api-contract';
import roadmapTopics from '@pela/fixtures/mock/roadmap-topics.json';
import type { CefrLevel } from '../../../../domain/types';
import { fail, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';

/**
 * `GET /roadmap` TỐI THIỂU của server giả: chỉ đủ để Writing chọn chủ đề ở cấp hiện tại (API-55). Topic theo seed
 * (`roadmap-topics.json`); không có Lesson, Final Test luôn khoá. Màn Lộ trình vẫn dùng mock cũ, không đọc handler này.
 */

interface SeedTopic {
  topicId: string;
  level: CefrLevel;
  name: string;
  orderIndex: number;
}

const TOPICS = (roadmapTopics as { topics: SeedTopic[] }).topics;
const LEVELS: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export interface RoadmapHandlerDeps {
  /** Cấp hiện tại của người học; null = chưa xếp lớp. */
  learnerLevel: () => CefrLevel | null;
}

const lockedFinalTest: Schemas['RoadmapTopic']['finalTest'] = {
  status: 'locked',
  lockReason: 'lessons_incomplete',
  unlockCycle: 1,
  attemptsUsed: 0,
  attemptsAllowed: 3,
  questionCount: 20,
  starsEarnedSinceLock: 0,
  starsRequiredToUnlock: 30,
};

export function registerRoadmapHandlers(server: FakeServer, deps: RoadmapHandlerDeps): void {
  server.on('GET /roadmap', (req) => {
    const current = deps.learnerLevel();
    if (!current) return fail(409, 'ONBOARDING_INCOMPLETE');
    const asked = req.query.get('level');
    if (asked && !LEVELS.includes(asked as CefrLevel)) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'level', message: 'invalid' }] });
    const level = (asked as CefrLevel | null) ?? current;
    const topics: Schemas['RoadmapTopic'][] = TOPICS.filter((t) => t.level === level).map((t) => ({
      topicId: t.topicId,
      level: t.level,
      name: t.name,
      orderIndex: t.orderIndex,
      status: t.orderIndex === 1 ? 'in_progress' : 'locked',
      lockReason: t.orderIndex === 1 ? null : 'previous_topic',
      lessons: [],
      finalTest: lockedFinalTest,
    }));
    return reply(200, { level, currentLevel: current, topics });
  });
}
