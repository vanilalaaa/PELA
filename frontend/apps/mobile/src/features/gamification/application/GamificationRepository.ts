import type { Badge, UserStats } from './types';

export interface GamificationRepository {
  getStats(): Promise<UserStats>;
  getBadges(): Promise<Badge[]>;
  /** Đổi huy hiệu hiển thị; server từ chối nếu quá 3 (BR-22). */
  setDisplayedBadges(badgeIds: string[]): Promise<Badge[]>;
}
