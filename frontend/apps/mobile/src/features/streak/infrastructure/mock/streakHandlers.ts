import { fail, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import { dayNumber, learnerStats, RESTORES_PER_MONTH, type StreakView } from '../../../../core/infrastructure/fakeServer/learnerStats';

/**
 * `/streak`, `/streak/restore`, `/streak/history` của server giả (UC-13, BR-11, BR-27). Đọc từ sổ chung nên chuỗi khớp
 * Trang chủ, Hồ sơ và Xếp hạng; học một phiên (ở bất kỳ màn nào) làm chuỗi và lịch đổi theo.
 */

export const STREAK_SCENARIOS = {
  lost: 'streak.lost',
  restoreAvailable: 'streak.restoreAvailable',
  restoreExhausted: 'streak.restoreExhausted',
  restoreFailed: 'streak.restoreFailed',
} as const;

const SCENARIO_DESCRIPTIONS: Record<string, string> = {
  [STREAK_SCENARIOS.lost]: 'Streak: đã đứt (lỡ từ 2 ngày, không khôi phục được)',
  [STREAK_SCENARIOS.restoreAvailable]: 'Streak: lỡ đúng 1 ngày, còn lượt khôi phục',
  [STREAK_SCENARIOS.restoreExhausted]: 'Streak: lỡ đúng 1 ngày, đã hết lượt tháng này',
  [STREAK_SCENARIOS.restoreFailed]: 'Streak: khôi phục lỗi (500)',
};

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function registerStreakHandlers(server: FakeServer): void {
  const stats = learnerStats(server);
  for (const id of Object.values(STREAK_SCENARIOS)) server.defineScenario({ id, description: SCENARIO_DESCRIPTIONS[id]! });

  /** Kịch bản chỉ ghi đè lúc đọc; chuỗi đã khôi phục thì trở lại trạng thái thật. */
  const view = (): StreakView => {
    if (server.isScenario(STREAK_SCENARIOS.lost)) return { lastDay: -3 };
    if (server.isScenario(STREAK_SCENARIOS.restoreExhausted)) return { lastDay: -2, restoresUsed: RESTORES_PER_MONTH };
    if (server.isScenario(STREAK_SCENARIOS.restoreAvailable)) return { lastDay: -2, restoresUsed: 1 };
    return {};
  };

  server.on('GET /streak', (req) => reply(200, stats.streak(req.userId!, view())));

  server.on('POST /streak/restore', (req) => {
    if (server.isScenario(STREAK_SCENARIOS.restoreFailed)) return fail(500, 'INTERNAL_ERROR');
    const result = stats.restore(req.userId!, view());
    if (!result.ok) return fail(409, result.code);
    return reply(200, result.snapshot);
  });

  server.on('GET /streak/history', (req) => {
    const month = req.query.get('month') ?? new Date(dayNumber(server.now()) * 86_400_000).toISOString().slice(0, 7);
    if (!MONTH.test(month)) return fail(422, 'VALIDATION_FAILED');
    return reply(200, { month, days: stats.history(req.userId!, month) });
  });
}
