import { describe, expect, it } from 'vitest';
import { hasNoFriends, leaderboardLayout } from './leaderboardUseCases';
import type { Leaderboard, LeaderboardEntry } from './types';

const entry = (n: number, isMe = false): LeaderboardEntry => ({
  userId: `u${n}`,
  fullName: `User ${n}`,
  avatarUrl: null,
  starTotal: 100 - n,
  rank: n,
  isMe,
  featuredBadges: [],
});
const board = (entries: LeaderboardEntry[], me: LeaderboardEntry | null = null): Leaderboard => ({
  scope: 'friends',
  period: 'weekly',
  periodStart: '2026-12-14',
  entries,
  me,
  computedAt: null,
});

describe('leaderboardLayout', () => {
  it('ba người đầu lên bục, còn lại thành dòng', () => {
    const layout = leaderboardLayout(board([1, 2, 3, 4].map((n) => entry(n, n === 4))));
    expect(layout.podium.map((e) => e.rank)).toEqual([1, 2, 3]);
    expect(layout.rows.map((e) => e.rank)).toEqual([4]);
    expect(layout.pinned).toBeNull();
  });

  it('dưới ba người thì không dựng bục', () => {
    expect(leaderboardLayout(board([entry(1, true)])).podium).toEqual([]);
    expect(hasNoFriends(board([entry(1, true)]))).toBe(true);
  });

  it('mình ngoài danh sách thì ghim riêng', () => {
    expect(leaderboardLayout(board([entry(1)], entry(152, true))).pinned?.rank).toBe(152);
  });
});
