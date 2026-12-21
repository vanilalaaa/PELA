import type { StreakRepository } from './StreakRepository';
import type { StreakDay, StreakHistory, StreakRestore, StreakStatus } from './types';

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

/**
 * Số tháng lịch sử tối đa được tải khi tự đếm (mỗi tháng một lần gọi `/streak/history`). Chạm giới hạn mà chuỗi vẫn chưa đứt
 * thì không biết số thật nên trả null (màn dùng nhãn thay cho số), không hiển thị số bị cắt.
 */
export const MAX_HISTORY_MONTHS = 6;

const previousDay = (date: string) => toDate(Date.parse(`${date}T00:00:00Z`) - DAY_MS);

/**
 * Số ngày học liên tiếp ngay trước `missedDate` (33d "Khôi phục chuỗi n ngày"): đếm ngược từ ngày hôm trước, ngày `active`
 * hoặc `restored` đều nối chuỗi, dừng ở ngày đầu tiên không có trong lịch sử. Chỉ tải thêm tháng cũ khi chuỗi chạm đầu tháng
 * đã tải, tối đa {@link MAX_HISTORY_MONTHS} tháng; quá giới hạn thì null. Chỉ để hiển thị: khôi phục vẫn do server quyết (BR-23).
 */
export async function pendingStreakLength(
  missedDate: string,
  getHistory: (month: string) => Promise<StreakHistory>,
): Promise<number | null> {
  const studied = new Set<string>();
  const loaded = new Set<string>();
  let count = 0;
  for (let day = previousDay(missedDate); ; day = previousDay(day)) {
    const month = day.slice(0, 7);
    if (!loaded.has(month)) {
      if (loaded.size >= MAX_HISTORY_MONTHS) return null;
      loaded.add(month);
      (await getHistory(month)).days.forEach((d) => studied.add(d.date));
    }
    if (!studied.has(day)) break;
    count += 1;
  }
  return count;
}

/**
 * Số ngày chờ khôi phục cho 33d: dùng `restore.streakToRestore` của server khi có (không gọi lịch sử); thiếu thì tự đếm
 * bằng {@link pendingStreakLength}. null khi không áp dụng hoặc không đếm được.
 */
export async function resolvePendingStreak(restore: StreakRestore, getHistory: (month: string) => Promise<StreakHistory>): Promise<number | null> {
  if (!restore.available || !restore.missedDate) return null;
  if (typeof restore.streakToRestore === 'number') return restore.streakToRestore;
  return pendingStreakLength(restore.missedDate, getHistory).catch(() => null);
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
