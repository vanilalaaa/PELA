import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { StreakRepository } from '../application/StreakRepository';
import { toStreakHistory, toStreakStatus } from './streakMappers';

export function createApiStreakRepository(client: PelaClient): StreakRepository {
  return {
    getStreak: () => call(async () => toStreakStatus(unwrap(await client.GET('/streak')))),
    restoreStreak: () => call(async () => toStreakStatus(unwrap(await client.POST('/streak/restore')))),
    getHistory: (month) => call(async () => toStreakHistory(unwrap(await client.GET('/streak/history', { params: { query: month ? { month } : {} } })))),
  };
}
