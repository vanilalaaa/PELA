import type { StreakRepository } from './StreakRepository';
import type { StreakDay, StreakStatus } from './types';

/**
 * Trạng thái hiển thị của màn Streak (33, 33c, 33d), suy từ dữ liệu server (không tự tính streak, BR-23):
 * - `restorable`: lỡ đúng 1 ngày và còn lượt (33d).
 * - `restoreExhausted`: lỡ đúng 1 ngày nhưng hết lượt tháng này.
 * - `active`: đang có chuỗi (33).
 * - `lost`: chuỗi đã đứt (lỡ từ 2 ngày) hoặc có ngày học trước đó nhưng chuỗi về 0 (33c).
 * - `none`: chưa từng học, chưa có chuỗi.
 */
export type StreakMode = 'active' | 'restorable' | 'restoreExhausted' | 'lost' | 'none';

export function streakMode(s: StreakStatus): StreakMode {
  if (s.restore.available) return 'restorable';
  if (s.restore.missedDate !== null) return 'restoreExhausted';
  if (s.currentStreak > 0) return 'active';
  return s.lastActiveDate !== null || s.longestStreak > 0 ? 'lost' : 'none';
}

export type WeekDayState = 'done' | 'today' | 'future' | 'missed' | 'restored' | 'pending';

export interface WeekDay {
  date: string;
  /** 0 = Thứ Hai … 6 = Chủ nhật. */
  weekday: number;
  state: WeekDayState;
}

const DAY_MS = 86_400_000;
const toDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Bảy ngày của tuần chứa `today` (Thứ Hai đến Chủ nhật, YYYY-MM-DD theo giờ local): ngày học `done`, đã khôi phục `restored`,
 * hôm nay `today` (hoặc `done` nếu đã học), ngày qua không học `missed`, ngày tới `future`. Hôm nay chưa học mà chuỗi
 * đang còn thì `pending`.
 */
export function weekDays(today: string, days: readonly StreakDay[], streakAlive: boolean): WeekDay[] {
  const base = Date.parse(`${today}T00:00:00Z`);
  const weekday = (new Date(base).getUTCDay() + 6) % 7;
  const kinds = new Map(days.map((d) => [d.date, d.kind]));
  return Array.from({ length: 7 }, (_, i) => {
    const date = toDate(base + (i - weekday) * DAY_MS);
    const kind = kinds.get(date);
    let state: WeekDayState;
    if (date === today) state = kind === 'active' ? 'done' : streakAlive ? 'pending' : 'today';
    else if (date > today) state = 'future';
    else state = kind === 'active' ? 'done' : kind === 'restored' ? 'restored' : 'missed';
    return { date, weekday: i, state };
  });
}

/** YYYY-MM-DD → dd/MM (vi) hoặc MM/dd (en) cho dòng "làm mới ngày 01/10". */
export function firstOfNextMonth(today: string): string {
  const d = new Date(`${today}T00:00:00Z`);
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  return next.toISOString().slice(0, 10);
}

export type StreakUseCases = StreakRepository;

export function createStreakUseCases(repo: StreakRepository): StreakUseCases {
  return {
    getStreak: () => repo.getStreak(),
    restoreStreak: () => repo.restoreStreak(),
    getHistory: (month) => repo.getHistory(month),
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Ngày theo giờ máy, dạng YYYY-MM-DD. */
export function localDate(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Các tháng (YYYY-MM) mà tuần chứa `today` chạm tới, để tải lịch đủ bảy ngày khi tuần nằm giữa hai tháng. */
export function weekMonths(today: string): string[] {
  const days = weekDays(today, [], false);
  return [...new Set(days.map((d) => d.date.slice(0, 7)))];
}
