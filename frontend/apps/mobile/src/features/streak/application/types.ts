/** UC-13 streak (SRS 4.1.19, BR-11, BR-27). Mọi số do server tính (BR-23); hình dạng theo openapi `/streak`. */
export interface StreakRestore {
  /** Lỡ đúng 1 ngày và còn lượt trong tháng. */
  available: boolean;
  /** Ngày bị lỡ (hôm qua); null khi không lỡ đúng một ngày. */
  missedDate: string | null;
  restoresUsed: number;
  restoresPerMonth: number;
  /** Số ngày của chuỗi đang chờ khôi phục, do server tính. Đề xuất ở API (chưa có trong openapi): thiếu thì null và mobile tự đếm. */
  streakToRestore?: number | null;
}

export interface StreakStatus {
  currentStreak: number;
  longestStreak: number;
  /** YYYY-MM-DD theo giờ local của learner. */
  lastActiveDate: string | null;
  activeToday: boolean;
  restore: StreakRestore;
}

export interface StreakDay {
  date: string;
  kind: 'active' | 'restored';
}

export interface StreakHistory {
  month: string;
  days: StreakDay[];
}
