import { MAX_DISPLAYED_BADGES } from './gamificationUseCases';
import type { Badge, BadgeCategory } from './types';

/** 7 nhóm huy hiệu Release 1.0 theo thứ tự SRS (UC-13 bước 3). */
export const BADGE_GROUPS: readonly BadgeCategory[] = ['first_steps', 'streak', 'vocabulary', 'topic', 'writing', 'listening', 'social'];

export interface BadgeGroup {
  category: BadgeCategory;
  badges: Badge[];
  earnedCount: number;
}

/** Nhóm theo 7 nhóm, mỗi nhóm xếp theo cấp. Nhóm không có trong danh sách thì bỏ. */
export function groupBadges(badges: readonly Badge[]): BadgeGroup[] {
  return BADGE_GROUPS.map((category) => {
    const list = badges.filter((b) => b.category === category).sort((a, b) => a.tier - b.tier);
    return { category, badges: list, earnedCount: list.filter((b) => b.earnedAt !== null).length };
  }).filter((g) => g.badges.length > 0);
}

/** Huy hiệu đang ghim, theo thứ tự trong danh sách. */
export const pinnedIds = (badges: readonly Badge[]) => badges.filter((b) => b.isDisplayed).map((b) => b.badgeId);

export type PinToggle = { ok: true; ids: string[] } | { ok: false; reason: 'locked' | 'max' };

/** Ghim/bỏ ghim (BR-22): chỉ huy hiệu đã đạt, tối đa 3; bỏ ghim luôn được. */
export function togglePin(badges: readonly Badge[], badgeId: string): PinToggle {
  const ids = pinnedIds(badges);
  if (ids.includes(badgeId)) return { ok: true, ids: ids.filter((id) => id !== badgeId) };
  const badge = badges.find((b) => b.badgeId === badgeId);
  if (!badge || badge.earnedAt === null) return { ok: false, reason: 'locked' };
  if (ids.length >= MAX_DISPLAYED_BADGES) return { ok: false, reason: 'max' };
  return { ok: true, ids: [...ids, badgeId] };
}

/**
 * Lỗi khi lưu huy hiệu ghim (`PUT /profile/featured-badges`): 422 BADGE_NOT_EARNED có câu riêng; lỗi khác câu chung.
 * App chỉ cho ghim huy hiệu đã đạt (`togglePin`), nên mã này chỉ gặp khi dữ liệu trên máy lệch với server.
 */
export type PinSaveFailure = 'saveFailed' | 'notEarned';
export const pinSaveFailure = (e: unknown): PinSaveFailure =>
  (e as { code?: unknown } | null)?.code === 'BADGE_NOT_EARNED' ? 'notEarned' : 'saveFailed';

/** Áp danh sách ghim mới lên danh sách (cập nhật lạc quan trước khi server trả). */
export const applyPins = (badges: readonly Badge[], ids: readonly string[]): Badge[] =>
  badges.map((b) => ({ ...b, isDisplayed: ids.includes(b.badgeId) }));

/** Tiến độ 0–1 cho huy hiệu chưa đạt (server tính progress). */
export const badgeProgress = (b: Badge) => (b.threshold > 0 ? Math.min(Math.max(b.progress / b.threshold, 0), 1) : 0);
