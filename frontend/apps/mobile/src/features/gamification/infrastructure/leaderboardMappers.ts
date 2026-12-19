import type { LeaderboardDto, LeaderboardEntryDto } from '../../../core/infrastructure/http/pendingContracts';
import { toCefrLevel } from '../../../core/infrastructure/http/cefrMapper';
import type { Leaderboard, LeaderboardEntry } from '../application/types';

const toEntry = (dto: LeaderboardEntryDto): LeaderboardEntry => ({
  userId: dto.userId,
  fullName: dto.fullName,
  avatarUrl: dto.avatarUrl ?? null,
  starTotal: dto.starTotal,
  rank: dto.rank,
  isMe: dto.isMe,
  cefrLevel: toCefrLevel(dto.cefrLevel),
});

export const toLeaderboard = (dto: LeaderboardDto): Leaderboard => ({
  scope: dto.scope,
  period: dto.period,
  periodStart: dto.periodStart,
  computedAt: dto.computedAt ?? null,
  entries: dto.entries.map(toEntry),
  me: dto.me ? toEntry(dto.me) : null,
});
