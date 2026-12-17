import type { Schemas } from '@pela/api-contract';
import type { Leaderboard, LeaderboardEntry } from '../application/types';

const toEntry = (dto: Schemas['LeaderboardEntry']): LeaderboardEntry => ({
  userId: dto.userId,
  fullName: dto.fullName,
  avatarUrl: dto.avatarUrl ?? null,
  starTotal: dto.starTotal,
  rank: dto.rank,
  isMe: dto.isMe,
  featuredBadges: dto.featuredBadges.slice(0, 3).map((b) => ({ badgeId: b.badgeId, name: b.name, category: b.category, tier: b.tier })),
});

export const toLeaderboard = (dto: Schemas['Leaderboard']): Leaderboard => ({
  scope: dto.scope,
  period: dto.period,
  periodStart: dto.periodStart,
  computedAt: dto.computedAt ?? null,
  entries: dto.entries.map(toEntry),
  me: dto.me ? toEntry(dto.me) : null,
});
