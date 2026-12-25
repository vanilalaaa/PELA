import { describe, expect, it, vi } from 'vitest';
import { SYNC_TABLES, type SyncPullPage } from './syncPullTypes';
import type { SyncLocalStore } from './syncPull';
import type { SyncOutbox } from './syncPush';
import type { SyncPushRecord, SyncPushResult } from './syncPushTypes';
import { createSyncUseCases } from './syncUseCases';

const empty = (): SyncPullPage['changes'] => Object.fromEntries(SYNC_TABLES.map((t) => [t, { created: [], updated: [], deleted: [] }])) as unknown as SyncPullPage['changes'];
const CANON = { starTotal: 42, currentStreak: 5, longestStreak: 9, lastActiveDate: '2026-12-24' };
const rec = { id: 'r1', kind: 'app_report', createdAt: 'x', payload: { reportId: 'r1' } } as unknown as SyncPushRecord;
const okPush = (): SyncPushResult => ({ syncId: 's', status: 'success', recordsSynced: 1, syncStartedAt: 'a', syncCompletedAt: 'b', canonical: CANON, results: [{ id: 'r1', kind: 'app_report', status: 'accepted', outcome: null, error: null }] });

function setup(push: () => Promise<SyncPushResult>, isCurrentUser?: (u: string) => boolean) {
  const order: string[] = [];
  const store: SyncLocalStore = { readState: async () => null, applyPage: async () => void order.push('apply') };
  const outbox: SyncOutbox = { pending: async () => [rec], settle: async (_u, r, f) => void order.push(`settle:${r.id}:${f.kind}`) };
  const onCanonical = vi.fn((_u: string, c: { starTotal: number }) => void order.push(`canonical:${c.starTotal}`));
  const sync = createSyncUseCases({
    source: { pull: async () => (order.push('pull'), { cursor: 'c', hasMore: false, reset: false, config: null, changes: empty() }) },
    store,
    now: () => 0,
    isOnline: () => true,
    push: { source: { push: async () => (order.push('push'), push()) }, outbox, deviceId: { get: async () => 'dev' } },
    onCanonical,
    isCurrentUser,
    rejections: { add: async () => undefined, list: async () => [], dismiss: async () => undefined },
  });
  return { sync, order, onCanonical };
}

describe('createSyncUseCases: push rồi pull', () => {
  it('gửi outbox, ghi số phận, thay tổng chuẩn rồi mới kéo', async () => {
    const { sync, order, onCanonical } = setup(async () => okPush());
    sync.worker.setUser('u');
    await sync.worker.request('manual');
    expect(order).toEqual(['push', 'settle:r1:done', 'canonical:42', 'pull', 'apply']);
    expect(onCanonical).toHaveBeenCalledWith('u', CANON);
  });

  it('push lỗi cả lô: không kéo, không ghi số phận, báo lỗi ở trạng thái đồng bộ', async () => {
    const { sync, order } = setup(async () => Promise.reject({ status: 503 }));
    sync.worker.setUser('u');
    await sync.worker.request('manual');
    expect(order).toEqual(['push']);
    expect(sync.worker.status().lastFailure).toBe('server');
  });
});

describe('createSyncUseCases: đổi tài khoản giữa lượt (SEC-4)', () => {
  it('người khác đăng nhập trong lúc push: không áp tổng chuẩn, không kéo', async () => {
    let current = 'u';
    const { sync, order, onCanonical } = setup(async () => {
      current = 'v';
      return okPush();
    }, (u) => u === current);
    sync.worker.setUser('u');
    await sync.worker.request('manual');
    expect(onCanonical).not.toHaveBeenCalled();
    expect(order).not.toContain('pull');
  });
});
