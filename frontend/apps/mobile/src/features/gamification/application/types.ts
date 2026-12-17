import type { IsoDateTime, LocalDate } from '../../../domain/types';

/** UC-12 xếp hạng, UC-13 streak & huy hiệu (SRS 4.1.19–4.1.22, 4.1.31, 4.1.32). Mọi số do server tính (BR-23). */
export interface Streak {
  currentStreak: number;
  longestStreak: number;
  restoresUsed: number;
  lastActiveDate: LocalDate | null;
  /** Các ngày đã học gần đây để vẽ lịch tuần (Streak day). */
  activeDates: LocalDate[];
}

export type BadgeCategory = 'first_steps' | 'streak' | 'vocabulary' | 'topic' | 'writing' | 'listening' | 'social' | 'star';

export interface Badge {
  badgeId: string;
  name: string;
  description: string;
  iconUrl: string;
  category: BadgeCategory;
  tier: number;
  threshold: number;
  /** Tiến độ hiện tại so với threshold (server tính). */
  progress: number;
  earnedAt: IsoDateTime | null;
  /** Tối đa 3 huy hiệu hiển thị trên hồ sơ (BR-22). */
  isDisplayed: boolean;
}

export type LeaderboardPeriod = 'weekly' | 'all_time';
export type LeaderboardScope = 'friends' | 'global';

/** Huy hiệu đang hiển thị của một dòng xếp hạng (tối đa 3, BR-22). */
export interface FeaturedBadge {
  badgeId: string;
  name: string;
  category: string;
  tier: number;
}

export interface LeaderboardEntry {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  starTotal: number;
  rank: number;
  isMe: boolean;
  featuredBadges: FeaturedBadge[];
}

export interface Leaderboard {
  scope: LeaderboardScope;
  period: LeaderboardPeriod;
  periodStart: LocalDate;
  entries: LeaderboardEntry[];
  /** Dòng của người gọi; null khi chưa có sao trong kỳ (chỉ ở global). */
  me: LeaderboardEntry | null;
  computedAt: IsoDateTime | null;
}

export interface UserStats {
  starTotal: number;
  currentStreak: number;
}
