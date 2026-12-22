import type { LearnerStatsPort, LearnerTotals, StarSource } from '../../application/learnerStatsPort';
import type { FakeServer } from './createFakeServer';

/**
 * Sổ sao và chuỗi ngày học của server giả, như `star_event` + `streak` của backend. Mọi nơi hiển thị tổng sao, streak
 * (Trang chủ, Hồ sơ, pill màn luyện tập, Xếp hạng) đọc từ đây. Final Test và Test nâng cấp không cộng sao (BR-10).
 */

/** Mốc dữ liệu mẫu: tổng sao và chuỗi ngày trước khi người học làm gì trong app. */
export const BASE_STAR_TOTAL = 1250;
export const BASE_STREAK = 12;
export const BASE_LONGEST_STREAK = 14;
/** `streak.restores_per_month` (system_setting, BR-27); server thật đọc từ cấu hình. */
export const RESTORES_PER_MONTH = 3;

/** Ngày học và tuần xếp hạng theo Asia/Ho_Chi_Minh (BR-5, BR-12: múi giờ mặc định, UTC+7). */
const OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;

interface LearnerState {
  /** Sự kiện cộng sao theo `source:sessionId`. */
  events: Record<string, { stars: number; day: number }>;
  streak: { count: number; lastDay: number };
  /** Kỷ lục mẫu ban đầu; tăng khi chuỗi hiện tại vượt qua. */
  longest: number;
  /** Các ngày có phiên học (lịch Streak): mẫu ban đầu là chuỗi mẫu, rồi cộng ngày học trong app. */
  activeDays: number[];
  /** Ngày đã khôi phục (BR-27) và số lượt đã dùng theo tháng `YYYY-MM`. */
  restoredDays: number[];
  restoresByMonth: Record<string, number>;
  /** true = chuỗi vẫn là dữ liệu mẫu chưa có hoạt động nào: ngày của mẫu tính lại theo "hôm nay" mỗi lần đọc. */
  seeded?: boolean;
}

interface StatsState {
  learners: Record<string, LearnerState>;
}

export const dayNumber = (ms: number) => Math.floor((ms + OFFSET_MS) / DAY_MS);
/** Thứ Hai của tuần chứa `day` (ngày 0 = thứ Năm 01/01/1970). */
export const weekStartDay = (day: number) => day - ((day + 3) % 7);

/** Ghi đè lúc đọc để thử các tình huống (Dev UI Kit): không đổi trạng thái đã lưu. */
export interface StreakView {
  lastDay?: number;
  restoresUsed?: number;
}

export interface StreakSnapshot {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  activeToday: boolean;
  restore: { available: boolean; missedDate: string | null; restoresUsed: number; restoresPerMonth: number };
}

export type RestoreResult = { ok: true; snapshot: StreakSnapshot } | { ok: false; code: 'STREAK_RESTORE_NOT_AVAILABLE' | 'STREAK_RESTORE_LIMIT_REACHED' };

/** Ngày dạng YYYY-MM-DD của số ngày `day` (đã tính theo UTC+7). */
export const dayToDate = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

export interface FakeLearnerStats {
  /** Ghi một lần theo (nguồn, id); gọi lại không đổi gì. */
  record(userId: string, source: StarSource, sessionId: string, stars: number): void;
  totals(userId: string): LearnerTotals;
  /** Sao cộng trong tuần hiện tại (Xếp hạng "Tuần này"). */
  weeklyStars(userId: string): number;
  /** GET /streak: chuỗi hiện tại, kỷ lục và khả năng khôi phục (BR-11, BR-27). */
  streak(userId: string, view?: StreakView): StreakSnapshot;
  /** POST /streak/restore: lỡ đúng 1 ngày và còn lượt trong tháng thì giữ lại chuỗi. */
  restore(userId: string, view?: StreakView): RestoreResult;
  /** GET /streak/history: ngày học và ngày đã khôi phục trong tháng `YYYY-MM`. */
  history(userId: string, month: string, view?: StreakView): { date: string; kind: 'active' | 'restored' }[];
}

export function learnerStats(server: FakeServer): FakeLearnerStats {
  const state = server.slice<StatsState>('learnerStats', () => ({ learners: {} }));
  const of = (userId: string): LearnerState => {
    const all = state.get().learners;
    // Chuỗi mẫu tính tới hôm qua: học hôm nay thì tăng thêm 1.
    if (!all[userId]) {
      const yesterday = dayNumber(server.now()) - 1;
      all[userId] = {
        events: {},
        streak: { count: BASE_STREAK, lastDay: yesterday },
        longest: BASE_LONGEST_STREAK,
        activeDays: Array.from({ length: BASE_STREAK }, (_, i) => yesterday - i),
        restoredDays: [],
        restoresByMonth: {},
        seeded: true,
      };
    }
    const learner = all[userId]!;
    // Dữ liệu lưu từ bản cũ chưa có cờ `seeded`: chưa có hoạt động nào thì vẫn là chuỗi mẫu.
    learner.seeded ??= Object.keys(learner.events ?? {}).length === 0 && (learner.restoredDays ?? []).length === 0;
    // Ngày hoạt động của mẫu là tương đối so với hôm nay (chuỗi liên tục theo seed, không về 0 khi sang ngày).
    if (learner.seeded) {
      const yesterday = dayNumber(server.now()) - 1;
      learner.streak = { count: learner.streak.count, lastDay: yesterday };
      learner.activeDays = Array.from({ length: learner.streak.count }, (_, i) => yesterday - i);
    }
    // Dữ liệu đã lưu từ bản cũ chưa có các trường streak: bổ sung để đọc không lỗi.
    const lastDay = learner.streak.lastDay;
    learner.longest ??= Math.max(BASE_LONGEST_STREAK, learner.streak.count);
    learner.activeDays ??= Array.from({ length: learner.streak.count }, (_, i) => lastDay - i);
    learner.restoredDays ??= [];
    learner.restoresByMonth ??= {};
    return learner;
  };
  const snapshot = (learner: LearnerState, view: StreakView = {}): StreakSnapshot => {
    const today = dayNumber(server.now());
    const lastDay = view.lastDay !== undefined ? today + view.lastDay : learner.streak.lastDay;
    const used = view.restoresUsed ?? learner.restoresByMonth[dayToDate(today).slice(0, 7)] ?? 0;
    const alive = lastDay >= today - 1;
    const missedOne = lastDay === today - 2;
    return {
      currentStreak: alive ? learner.streak.count : 0,
      longestStreak: Math.max(learner.longest, alive ? learner.streak.count : 0),
      lastActiveDate: lastDay > 0 ? dayToDate(lastDay) : null,
      activeToday: lastDay === today,
      restore: { available: missedOne && used < RESTORES_PER_MONTH, missedDate: missedOne ? dayToDate(today - 1) : null, restoresUsed: used, restoresPerMonth: RESTORES_PER_MONTH },
    };
  };
  return {
    record(userId, source, sessionId, stars) {
      const learner = of(userId);
      const key = `${source}:${sessionId}`;
      if (learner.events[key]) return;
      const today = dayNumber(server.now());
      learner.seeded = false;
      learner.events[key] = { stars, day: today };
      const { count, lastDay } = learner.streak;
      if (lastDay !== today) learner.streak = { count: lastDay === today - 1 ? count + 1 : 1, lastDay: today };
      if (!learner.activeDays.includes(today)) learner.activeDays.push(today);
      learner.longest = Math.max(learner.longest, learner.streak.count);
      state.set(state.get());
    },
    totals(userId) {
      const learner = of(userId);
      const earned = Object.values(learner.events).reduce((sum, e) => sum + e.stars, 0);
      const alive = learner.streak.lastDay >= dayNumber(server.now()) - 1;
      return { starTotal: BASE_STAR_TOTAL + earned, currentStreak: alive ? learner.streak.count : 0 };
    },
    streak: (userId, view) => snapshot(of(userId), view),
    restore(userId, view) {
      const learner = of(userId);
      const before = snapshot(learner, view);
      if (before.restore.missedDate === null) return { ok: false, code: 'STREAK_RESTORE_NOT_AVAILABLE' };
      if (!before.restore.available) return { ok: false, code: 'STREAK_RESTORE_LIMIT_REACHED' };
      const today = dayNumber(server.now());
      const month = dayToDate(today).slice(0, 7);
      // Ngày lỡ được đánh dấu đã khôi phục; chuỗi giữ nguyên, tăng khi học hôm nay (BR-27).
      learner.seeded = false;
      learner.restoredDays.push(today - 1);
      learner.restoresByMonth[month] = (view?.restoresUsed ?? learner.restoresByMonth[month] ?? 0) + 1;
      learner.streak = { count: learner.streak.count, lastDay: today - 1 };
      state.set(state.get());
      return { ok: true, snapshot: snapshot(learner) };
    },
    history(userId, month, view) {
      const learner = of(userId);
      // Kịch bản đặt "lần học cuối" sớm hơn thật: ngày sau mốc đó coi như chưa học để lịch khớp trạng thái chuỗi.
      const cutoff = view?.lastDay !== undefined ? dayNumber(server.now()) + view.lastDay : Number.POSITIVE_INFINITY;
      const inMonth = (day: number) => day <= cutoff && dayToDate(day).startsWith(month);
      const byDate = new Map<string, 'active' | 'restored'>();
      for (const d of learner.activeDays.filter(inMonth)) byDate.set(dayToDate(d), 'active');
      for (const d of learner.restoredDays.filter(inMonth)) byDate.set(dayToDate(d), 'restored');
      return [...byDate].map(([date, kind]) => ({ date, kind })).sort((a, b) => a.date.localeCompare(b.date));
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
