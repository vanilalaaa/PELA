import { describe, expect, it, vi } from 'vitest';
import { SYNC_TABLES, type SyncConfig, type SyncPullPage } from './syncPullTypes';
import type { SyncLocalStore, SyncPullState } from './syncPull';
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

describe('setLocalDailyGoal (Hồ sơ học tập)', () => {
  it('ghi mục tiêu mới vào config đã lưu của đúng người học; người khác thì không ghi', async () => {
    let state: SyncPullState | null = { userId: 'u-1', cursor: 'c', config: { version: 'v20', values: { dailyGoalMinutes: 20 } } as unknown as SyncConfig };
    const writes: SyncPullState[] = [];
    const sync = createSyncUseCases({
      source: { pull: async () => ({ cursor: 'c', hasMore: false, reset: false, config: null, changes: empty() }) },
      store: { readState: async () => state, applyPage: async () => undefined, writeState: async (s) => void writes.push((state = s)) },
      now: () => 0,
      isOnline: () => true,
      rejections: { add: async () => undefined, list: async () => [], dismiss: async () => undefined },
    });
    await sync.setLocalDailyGoal('u-other', 10);
    expect(writes).toHaveLength(0);
    await sync.setLocalDailyGoal('u-1', 10);
    expect(writes).toHaveLength(1);
    expect(state?.config).toEqual({ version: 'v20', values: { dailyGoalMinutes: 10 } });
  });
});
