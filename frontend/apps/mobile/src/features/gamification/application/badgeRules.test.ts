import { describe, expect, it } from 'vitest';
import { applyPins, badgeProgress, groupBadges, pinnedIds, togglePin } from './badgeRules';
import type { Badge, BadgeCategory } from './types';

const badge = (id: string, category: BadgeCategory, tier: number, earned: boolean, pinned = false): Badge => ({
  badgeId: id,
  name: `Cấp ${tier}`,
  description: '',
  iconUrl: '',
  category,
  tier,
  threshold: 10,
  progress: earned ? 10 : 4,
  earnedAt: earned ? '2026-10-01T00:00:00Z' : null,
  isDisplayed: pinned,
});

const s2 = badge('s2', 'streak', 2, false);
const list = [
  s2,
  badge('s1', 'streak', 1, true, true),
  badge('f1', 'first_steps', 1, true, true),
  badge('v1', 'vocabulary', 1, true, true),
  badge('v2', 'vocabulary', 2, true),
];

describe('huy hiệu (UC-13, BR-22)', () => {
  it('nhóm theo thứ tự SRS, cấp tăng dần, đếm đã đạt', () => {
    const g = groupBadges(list);
    expect(g.map((x) => x.category)).toEqual(['first_steps', 'streak', 'vocabulary']);
    expect(g[1]?.badges.map((b) => b.tier)).toEqual([1, 2]);
    expect(g[1]?.earnedCount).toBe(1);
  });

  it('ghim thứ 4 bị chặn; bỏ ghim luôn được; chưa đạt không ghim được', () => {
    expect(togglePin(list, 'v2')).toEqual({ ok: false, reason: 'max' });
    expect(togglePin(list, 's1')).toEqual({ ok: true, ids: ['f1', 'v1'] });
    expect(togglePin(applyPins(list, ['f1']), 's2')).toEqual({ ok: false, reason: 'locked' });
    expect(togglePin(applyPins(list, ['f1']), 'v2')).toEqual({ ok: true, ids: ['f1', 'v2'] });
  });

  it('áp ghim lạc quan và đọc lại', () => {
    expect(pinnedIds(applyPins(list, ['v2']))).toEqual(['v2']);
  });

  it('tiến độ chặn 0–1', () => {
    expect(badgeProgress(s2)).toBe(0.4);
    expect(badgeProgress({ ...s2, threshold: 0 })).toBe(0);
  });
});
