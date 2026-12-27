import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import { SYNC_PULL_LIMIT, type SyncPullSource } from '../application/syncPullTypes';

export function createApiSyncPullSource(client: PelaClient): SyncPullSource {
  return {
    pull: (since, limit = SYNC_PULL_LIMIT) =>
      call(async () => unwrap(await client.GET('/sync/pull', { params: { query: since ? { since, limit } : { limit } } }))),
  };
}
