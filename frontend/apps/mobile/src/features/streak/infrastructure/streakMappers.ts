import type { Schemas } from '@pela/api-contract';
import type { StreakHistory, StreakStatus } from '../application/types';

export function toStreakStatus(dto: Schemas['Streak']): StreakStatus {
  return {
    currentStreak: dto.currentStreak,
    longestStreak: dto.longestStreak,
    lastActiveDate: dto.lastActiveDate ?? null,
    activeToday: dto.activeToday,
    restore: {
      available: dto.restore.available,
      missedDate: dto.restore.missedDate ?? null,
      restoresUsed: dto.restore.restoresUsed,
      restoresPerMonth: dto.restore.restoresPerMonth,
      // Trường đề xuất, openapi chưa có: nhận nếu server đã trả, thiếu thì null.
      streakToRestore: (dto.restore as { streakToRestore?: number | null }).streakToRestore ?? null,
    },
  };
}

export function toStreakHistory(dto: Schemas['StreakHistory']): StreakHistory {
  return { month: dto.month, days: dto.days.map((d) => ({ date: d.date, kind: d.kind })) };
}
