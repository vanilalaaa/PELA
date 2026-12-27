import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { LeaderboardRepository } from '../application/LeaderboardRepository';
import { toLeaderboard } from './leaderboardMappers';

export function createApiLeaderboardRepository(client: PelaClient): LeaderboardRepository {
  return {
    get: (scope, period) =>
      call(async () => toLeaderboard(unwrap(await client.GET('/leaderboard', { params: { query: { scope, period } } })))),
  };
}
