import type { StreakHistory, StreakStatus } from './types';

export interface StreakRepository {
  getStreak(): Promise<StreakStatus>;
  /** 409 STREAK_RESTORE_NOT_AVAILABLE hoặc STREAK_RESTORE_LIMIT_REACHED khi không khôi phục được. */
  restoreStreak(): Promise<StreakStatus>;
  /** `month` YYYY-MM; bỏ trống = tháng hiện tại. */
  getHistory(month?: string): Promise<StreakHistory>;
}
