import { describe, expect, it } from 'vitest';
import type { LeaderboardDto } from '../../../core/infrastructure/http/pendingContracts';
import { toLeaderboard } from './leaderboardMappers';

const dto = (entry: Record<string, unknown>) =>
  ({
    scope: 'friends',
    period: 'weekly',
    periodStart: '2026-12-14',
    entries: [{ rank: 1, userId: 'u1', fullName: 'A', starTotal: 5, featuredBadges: [], isMe: false, ...entry }],
    me: null,
  }) as unknown as LeaderboardDto;

describe('leaderboardMappers', () => {
  it('cấp CEFR (API-61): hợp lệ thì giữ, thiếu hoặc lạ thì null', () => {
    expect(toLeaderboard(dto({ cefrLevel: 'b1' })).entries[0]?.cefrLevel).toBe('B1');
    expect(toLeaderboard(dto({})).entries[0]?.cefrLevel).toBeNull();
    expect(toLeaderboard(dto({ cefrLevel: 'Z9' })).entries[0]?.cefrLevel).toBeNull();
  });
});
