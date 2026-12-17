import type { SnapshotStore } from '../../../core/application/snapshot';
import type { LeaderboardRepository } from './LeaderboardRepository';
import type { Leaderboard, LeaderboardEntry, LeaderboardPeriod, LeaderboardScope } from './types';

export interface LeaderboardUseCases {
  get(scope: LeaderboardScope, period: LeaderboardPeriod): Promise<Leaderboard>;
  /** Ảnh chụp riêng cho từng cặp phạm vi, kỳ để xem được khi mất mạng. */
  snapshots(scope: LeaderboardScope, period: LeaderboardPeriod): SnapshotStore<Leaderboard>;
  clear(): Promise<void>;
}

const SCOPES: readonly LeaderboardScope[] = ['friends', 'global'];
const PERIODS: readonly LeaderboardPeriod[] = ['weekly', 'all_time'];

export function createLeaderboardUseCases(
  repo: LeaderboardRepository,
  createStore: (key: string) => SnapshotStore<Leaderboard>,
): LeaderboardUseCases {
  const snapshots: LeaderboardUseCases['snapshots'] = (scope, period) => createStore(`${scope}.${period}`);
  return {
    get: (scope, period) => repo.get(scope, period),
    snapshots,
    async clear() {
      await Promise.all(SCOPES.flatMap((s) => PERIODS.map((p) => snapshots(s, p).clear())));
    },
  };
}

export interface LeaderboardLayout {
  /** Ba dòng đầu cho bục; rỗng khi có ít hơn ba người. */
  podium: LeaderboardEntry[];
  rows: LeaderboardEntry[];
  /** Dòng của mình khi nằm ngoài danh sách (ngoài Top 100). */
  pinned: LeaderboardEntry | null;
}

export function leaderboardLayout(board: Leaderboard): LeaderboardLayout {
  const podium = board.entries.length >= 3 ? board.entries.slice(0, 3) : [];
  const inList = board.entries.some((e) => e.isMe);
  return { podium, rows: board.entries.slice(podium.length), pinned: inList ? null : board.me };
}

/** Phạm vi bạn bè mà chưa có ai ngoài mình. */
export const hasNoFriends = (board: Leaderboard) => board.scope === 'friends' && board.entries.every((e) => e.isMe);

export function parseLeaderboard(raw: unknown): Leaderboard | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Partial<Leaderboard>;
  return Array.isArray(b.entries) && typeof b.scope === 'string' && typeof b.period === 'string' ? (b as Leaderboard) : null;
}
