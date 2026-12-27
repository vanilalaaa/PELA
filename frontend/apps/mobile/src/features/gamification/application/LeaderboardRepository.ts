import type { Leaderboard, LeaderboardPeriod, LeaderboardScope } from './types';

/** UC-12: `GET /leaderboard` (openapi). Server tính và xếp hạng; không phân trang (global là Top 100). */
export interface LeaderboardRepository {
  get(scope: LeaderboardScope, period: LeaderboardPeriod): Promise<Leaderboard>;
}
