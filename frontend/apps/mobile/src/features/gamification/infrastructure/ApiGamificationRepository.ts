import type { PelaClient, Schemas } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { GamificationRepository } from '../application/GamificationRepository';
import type { Badge } from '../application/types';

const toBadge = (dto: Schemas['Badge']): Badge => ({
  badgeId: dto.badgeId,
  name: dto.name,
  description: dto.description,
  iconUrl: dto.iconUrl,
  category: dto.category,
  tier: dto.tier,
  threshold: dto.threshold,
  progress: dto.progress,
  earnedAt: dto.earnedAt ?? null,
  isDisplayed: dto.isDisplayed,
});

/** Huy hiệu (UC-13) qua `GET /badges` và `PUT /profile/featured-badges`; sao và streak lấy ở `GET /profile/me`. */
export function createApiGamificationRepository(client: PelaClient): GamificationRepository {
  const getBadges = () => call(async () => unwrap(await client.GET('/badges')).map(toBadge));
  return {
    getStats: () =>
      call(async () => {
        const me = unwrap(await client.GET('/profile/me'));
        return { starTotal: me.starTotal, currentStreak: me.currentStreak };
      }),
    getBadges,
    setDisplayedBadges: async (badgeIds) => {
      await call(async () => unwrap(await client.PUT('/profile/featured-badges', { body: { badgeIds } })));
      return getBadges();
    },
  };
}
