import gamificationFixture from '@pela/fixtures/mock/gamification.json';
import { clone, fixture, mockCall } from '../../../core/infrastructure/mock';
import { ApiRequestError } from '../../../core/infrastructure/http/ApiRequestError';
import { createMemoryKeyValueStore, type KeyValueStore } from '../../../core/infrastructure/storage/keyValueStore';
import type { GamificationRepository } from '../application/GamificationRepository';
import { MAX_DISPLAYED_BADGES } from '../application/gamificationUseCases';
import type { Badge, Leaderboard, Streak, UserStats } from '../application/types';

interface GamificationFixture {
  stats: UserStats;
  streak: Streak;
  badges: Badge[];
  leaderboard: Leaderboard;
}

const data = fixture<GamificationFixture>(gamificationFixture);
const PINS_KEY = 'mock.badges.pinned';

/** Huy hiệu mock với danh sách ghim đã lưu (dùng chung với hồ sơ mock). */
export async function readMockBadges(store: KeyValueStore): Promise<Badge[]> {
  let pins: string[] | null = null;
  try {
    const raw = await store.get(PINS_KEY);
    pins = raw ? (JSON.parse(raw) as string[]) : null;
  } catch {
    pins = null;
  }
  const badges = clone(data.badges);
  return pins ? badges.map((b) => ({ ...b, isDisplayed: pins.includes(b.badgeId) })) : badges;
}

export const resetMockBadges = (store: KeyValueStore) => store.remove(PINS_KEY);

/**
 * Mock UC-12/13. Ghim huy hiệu như server (BR-22): > 3 hoặc chưa đạt → 422 VALIDATION_FAILED; lưu trong
 * mockStore để còn sau khi mở lại app.
 */
export function createMockGamificationRepository(store: KeyValueStore = createMemoryKeyValueStore()): GamificationRepository {
  return {
    getStats: () => mockCall(() => clone(data.stats), { starTotal: 0, currentStreak: 0 }),
    getStreak: () =>
      mockCall(() => clone(data.streak), { currentStreak: 0, longestStreak: 0, restoresUsed: 0, lastActiveDate: null, activeDates: [] }),
    getBadges: async () => {
      const badges = await readMockBadges(store);
      return mockCall(() => badges, []);
    },
    setDisplayedBadges: async (ids) => {
      const badges = await readMockBadges(store);
      await mockCall(() => null, null);
      const earned = new Set(badges.filter((b) => b.earnedAt !== null).map((b) => b.badgeId));
      if (ids.length > MAX_DISPLAYED_BADGES || ids.some((id) => !earned.has(id))) {
        throw new ApiRequestError(422, 'VALIDATION_FAILED', 'VALIDATION_FAILED');
      }
      await store.set(PINS_KEY, JSON.stringify(ids));
      return badges.map((b) => ({ ...b, isDisplayed: ids.includes(b.badgeId) }));
    },
    getLeaderboard: (period) =>
      mockCall(() => ({ ...clone(data.leaderboard), period }), { ...clone(data.leaderboard), period, entries: [], me: null }),
  };
}
