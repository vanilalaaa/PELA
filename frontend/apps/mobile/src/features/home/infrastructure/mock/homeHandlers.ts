import type { Schemas } from '@pela/api-contract';
import type { CefrLevel } from '../../../../domain/types';
import { fail, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import { learnerStats } from '../../../../core/infrastructure/fakeServer/learnerStats';
import {
  LEARNING_SCENARIOS,
  type LearningModel,
} from '../../../../core/infrastructure/fakeServer/learningModel';
import type { HomeSummaryDto } from '../../../../core/infrastructure/http/pendingContracts';

/**
 * `GET /home/summary` của server giả (SRS 4.2.3, USE-2). Mọi số lấy từ cùng nguồn với các màn khác: sổ sao và streak
 * (`learnerStats`), tiến độ học (`learningModel`), thử thách hôm nay và số thẻ đến hạn (`GET /practice/hub`), số thông
 * báo chưa đọc (`GET /notifications`). openapi chưa có kỹ năng Nghe, Viết (API-23) nên chỉ trả Từ vựng.
 */

export interface HomeHandlerDeps {
  learnerLevel: () => CefrLevel | null | Promise<CefrLevel | null>;
  model: LearningModel;
}

export function registerHomeHandlers(server: FakeServer, deps: HomeHandlerDeps): void {
  const stats = learnerStats(server);

  /** Gọi một endpoint khác của chính server giả với cùng phiên (không qua lớp client). */
  async function internal<T>(path: string, auth: string | null): Promise<T | null> {
    try {
      const res = await server.fetch(`${server.baseUrl}${path}`, { headers: auth ? { Authorization: auth } : {} });
      return res.ok ? ((await res.json()) as T) : null;
    } catch {
      return null;
    }
  }

  server.on('GET /home/summary', async (req) => {
    const level = await deps.learnerLevel();
    if (!level) return fail(409, 'ONBOARDING_INCOMPLETE');
    const userId = req.userId!;
    const empty = server.isScenario(LEARNING_SCENARIOS.roadmapEmpty) || server.isScenario('empty');
    const topics = empty ? [] : deps.model.levelView(userId, level, level);
    const lessons = topics.flatMap((t) => t.lessons);
    const current = topics.find((t) => t.status !== 'completed' && t.status !== 'locked');
    const next = current?.lessons.find((l) => l.status !== 'completed' && l.status !== 'locked');
    const auth = req.headers.get('Authorization');
    const hub = server.isScenario(LEARNING_SCENARIOS.homeNoChallenge) ? null : await internal<{ challenge: Schemas['TodayChallenge']; dueReviewCount: number }>('/practice/hub', auth);
    const unread = await internal<{ unreadCount: number }>('/notifications?page=1&limit=1', auth);
    const totals = stats.totals(userId);
    const body: HomeSummaryDto = {
      cefrLevel: level,
      starTotal: totals.starTotal,
      currentStreak: totals.currentStreak,
      dueReviewCount: hub?.dueReviewCount ?? 0,
      unreadNotificationCount: unread?.unreadCount ?? 0,
      vocabulary: { done: lessons.filter((l) => l.status === 'completed').length, total: lessons.length },
      continueLesson:
        current && next
          ? {
              topicId: current.topic.topicId,
              topicName: current.topic.name,
              topicOrder: current.topic.orderIndex,
              lessonId: next.lesson.lessonId,
              lessonOrder: next.lesson.orderIndex,
              lessonCount: current.lessons.length,
            }
          : null,
      challenge: hub?.challenge,
    };
    return reply(200, body);
  });
}
