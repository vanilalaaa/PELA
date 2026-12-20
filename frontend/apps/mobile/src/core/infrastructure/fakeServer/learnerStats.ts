import type { LearnerStatsPort, LearnerTotals, StarSource } from '../../application/learnerStatsPort';
import type { FakeServer } from './createFakeServer';

/**
 * Sổ sao và chuỗi ngày học của server giả, như `star_event` + `streak` của backend. Mọi nơi hiển thị tổng sao, streak
 * (Trang chủ, Hồ sơ, pill màn luyện tập, Xếp hạng) đọc từ đây. Final Test và Test nâng cấp không cộng sao (BR-10).
 */

/** Mốc dữ liệu mẫu: tổng sao và chuỗi ngày trước khi người học làm gì trong app. */
export const BASE_STAR_TOTAL = 1250;
export const BASE_STREAK = 12;

/** Ngày học và tuần xếp hạng theo Asia/Ho_Chi_Minh (BR-5, BR-12: múi giờ mặc định, UTC+7). */
const OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;

interface LearnerState {
  /** Sự kiện cộng sao theo `source:sessionId`. */
  events: Record<string, { stars: number; day: number }>;
  streak: { count: number; lastDay: number };
}

interface StatsState {
  learners: Record<string, LearnerState>;
}

export const dayNumber = (ms: number) => Math.floor((ms + OFFSET_MS) / DAY_MS);
/** Thứ Hai của tuần chứa `day` (ngày 0 = thứ Năm 01/01/1970). */
export const weekStartDay = (day: number) => day - ((day + 3) % 7);

export interface FakeLearnerStats {
  /** Ghi một lần theo (nguồn, id); gọi lại không đổi gì. */
  record(userId: string, source: StarSource, sessionId: string, stars: number): void;
  totals(userId: string): LearnerTotals;
  /** Sao cộng trong tuần hiện tại (Xếp hạng "Tuần này"). */
  weeklyStars(userId: string): number;
}

export function learnerStats(server: FakeServer): FakeLearnerStats {
  const state = server.slice<StatsState>('learnerStats', () => ({ learners: {} }));
  const of = (userId: string): LearnerState => {
    const all = state.get().learners;
    // Chuỗi mẫu tính tới hôm qua: học hôm nay thì tăng thêm 1.
    all[userId] ??= { events: {}, streak: { count: BASE_STREAK, lastDay: dayNumber(server.now()) - 1 } };
    return all[userId]!;
  };
  return {
    record(userId, source, sessionId, stars) {
      const learner = of(userId);
      const key = `${source}:${sessionId}`;
      if (learner.events[key]) return;
      const today = dayNumber(server.now());
      learner.events[key] = { stars, day: today };
      const { count, lastDay } = learner.streak;
      if (lastDay !== today) learner.streak = { count: lastDay === today - 1 ? count + 1 : 1, lastDay: today };
      state.set(state.get());
    },
    totals(userId) {
      const learner = of(userId);
      const earned = Object.values(learner.events).reduce((sum, e) => sum + e.stars, 0);
      const alive = learner.streak.lastDay >= dayNumber(server.now()) - 1;
      return { starTotal: BASE_STAR_TOTAL + earned, currentStreak: alive ? learner.streak.count : 0 };
    },
    weeklyStars(userId) {
      const from = weekStartDay(dayNumber(server.now()));
      return Object.values(of(userId).events).reduce((sum, e) => (e.day >= from ? sum + e.stars : sum), 0);
    },
  };
}

/** Cổng cho mock kiểu cũ: nạp và lưu trạng thái vì gọi ngoài một request của server giả. */
export function learnerStatsPort(server: FakeServer, userId: () => string): LearnerStatsPort {
  const stats = learnerStats(server);
  return {
    async read() {
      await server.load();
      return stats.totals(userId());
    },
    async record(source, sessionId, stars) {
      await server.load();
      stats.record(userId(), source, sessionId, stars);
      await server.flush();
    },
  };
}
