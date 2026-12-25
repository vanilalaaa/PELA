import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { SyncPushSource } from '../application/syncPushTypes';

export function createApiSyncPushSource(client: PelaClient): SyncPushSource {
  return {
    push: (deviceId, records, hasMore) => call(async () => unwrap(await client.POST('/sync/push', { body: { deviceId, records, hasMore } }))),
  };
}
