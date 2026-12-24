import { describe, expect, it, vi } from 'vitest';
import { SyncUserChangedError, fateOf, pushOutbox, splitBatches, type RecordFate, type SyncOutbox } from './syncPush';
import type { SyncPushRecord, SyncPushResult, SyncRecordResult } from './syncPushTypes';

const rec = (n: number): SyncPushRecord => ({ id: `r${n}`, kind: 'app_report', createdAt: 'x', payload: { reportId: `p${n}` } }) as unknown as SyncPushRecord;
const result = (id: string, over: Partial<SyncRecordResult>): SyncRecordResult => ({ id, kind: 'app_report', status: 'accepted', outcome: null, error: null, ...over });
const CANON = { starTotal: 10, currentStreak: 2, longestStreak: 3, lastActiveDate: '2026-12-24' };
const pushResult = (results: SyncRecordResult[]): SyncPushResult => ({ syncId: 's', status: 'success', recordsSynced: 0, syncStartedAt: 'a', syncCompletedAt: 'b', results, canonical: CANON });

function memoryOutbox(records: SyncPushRecord[], failSettle?: string) {
  const settled: [string, RecordFate['kind']][] = [];
  const outbox: SyncOutbox = {
    pending: async () => records,
    settle: async (_u, r, fate) => {
      if (r.id === failSettle) throw new Error('disk');
      settled.push([r.id, fate.kind]);
    },
  };
  return { outbox, settled };
}
const deviceId = { get: async () => 'dev-1' };

describe('fateOf: mọi số phận của một bản ghi', () => {
  it('accepted, duplicate, conflict → done kèm outcome', () => {
    for (const status of ['accepted', 'duplicate', 'conflict'] as const) {
      expect(fateOf(result('a', { status, outcome: { starsEarned: 3 } }))).toEqual({ kind: 'done', status, outcome: { starsEarned: 3 } });
    }
  });
  it('rejected retryable → retry (giữ lại)', () => {
    expect(fateOf(result('a', { status: 'rejected', error: { code: 'SERVICE_UNAVAILABLE', message: '', retryable: true } }))).toEqual({ kind: 'retry', code: 'SERVICE_UNAVAILABLE' });
  });
  it('rejected không retryable → drop kèm mã và details', () => {
    expect(fateOf(result('a', { status: 'rejected', error: { code: 'OFFLINE_SESSION_EXPIRED', message: '', details: { x: 1 }, retryable: false } }))).toEqual({ kind: 'drop', code: 'OFFLINE_SESSION_EXPIRED', details: { x: 1 } });
  });
  it('rejected thiếu error → retry (không mất bản ghi)', () => {
    expect(fateOf(result('a', { status: 'rejected', error: null }))).toEqual({ kind: 'retry', code: 'UNKNOWN' });
  });
  it('không có kết quả → unanswered (giữ lại)', () => {
    expect(fateOf(undefined)).toEqual({ kind: 'unanswered' });
  });
});

describe('splitBatches', () => {
  it('rỗng → một lô rỗng; 120 bản ghi → 50/50/20, hasMore đúng', () => {
    expect(splitBatches([])).toEqual([{ records: [], hasMore: false }]);
    const b = splitBatches(Array.from({ length: 120 }, (_, i) => i));
    expect(b.map((x) => [x.records.length, x.hasMore])).toEqual([[50, true], [50, true], [20, false]]);
    expect(b.flatMap((x) => x.records)).toEqual(Array.from({ length: 120 }, (_, i) => i));
  });
});

describe('pushOutbox', () => {
  it('outbox rỗng vẫn gửi một lô rỗng (mốc K36), trả canonical', async () => {
    const calls: [string, number, boolean][] = [];
    const out = await pushOutbox({ deviceId, outbox: memoryOutbox([]).outbox, source: { push: async (d, r, m) => (calls.push([d, r.length, m]), pushResult([])) } }, 'u1');
    expect(calls).toEqual([['dev-1', 0, false]]);
    expect(out).toEqual({ batches: 1, done: 0, retry: 0, drop: 0, canonical: CANON });
  });

  it('mỗi bản ghi nhận đúng số phận theo id, kể cả thiếu kết quả', async () => {
    const { outbox, settled } = memoryOutbox([rec(1), rec(2), rec(3), rec(4)]);
    const source = {
      push: async () =>
        pushResult([
          result('r3', { status: 'rejected', error: { code: 'X', message: '', retryable: false } }),
          result('r1', { status: 'duplicate' }),
          result('r2', { status: 'rejected', error: { code: 'Y', message: '', retryable: true } }),
        ]),
    };
    const out = await pushOutbox({ deviceId, outbox, source }, 'u1');
    expect(settled).toEqual([['r1', 'done'], ['r2', 'retry'], ['r3', 'drop'], ['r4', 'unanswered']]);
    expect(out).toMatchObject({ done: 1, retry: 2, drop: 1 });
  });

  it('nhiều lô: hasMore đúng, thứ tự giữ nguyên', async () => {
    const records = Array.from({ length: 5 }, (_, i) => rec(i + 1));
    const { outbox, settled } = memoryOutbox(records);
    const sent: [string[], boolean][] = [];
    await pushOutbox({ deviceId, outbox, source: { push: async (_d, r, m) => (sent.push([r.map((x) => x.id), m]), pushResult(r.map((x) => result(x.id, {})))) } }, 'u1', 2);
    expect(sent).toEqual([[['r1', 'r2'], true], [['r3', 'r4'], true], [['r5'], false]]);
    expect(settled.map((s) => s[0])).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
  });

  it('lỗi cả lô (mạng, 422, mất phản hồi): ném ra, không ghi số phận nào; lô trước đó đã ghi giữ nguyên', async () => {
    const { outbox, settled } = memoryOutbox([rec(1), rec(2), rec(3)]);
    let n = 0;
    const source = { push: async (_d: string, r: SyncPushRecord[]) => (++n === 2 ? Promise.reject({ status: 0, code: 'NETWORK_ERROR' }) : pushResult(r.map((x) => result(x.id, {})))) };
    await expect(pushOutbox({ deviceId, outbox, source }, 'u1', 2)).rejects.toMatchObject({ status: 0 });
    expect(settled).toEqual([['r1', 'done'], ['r2', 'done']]);
  });

  it('ghi số phận một bản ghi lỗi: các bản khác vẫn được ghi', async () => {
    const { outbox, settled } = memoryOutbox([rec(1), rec(2)], 'r1');
    await pushOutbox({ deviceId, outbox, source: { push: async (_d, r) => pushResult(r.map((x) => result(x.id, {}))) } }, 'u1');
    expect(settled).toEqual([['r2', 'done']]);
  });

  it('không còn là người đang đăng nhập: không đọc outbox, không gửi', async () => {
    const pending = vi.fn(async () => [rec(1)]);
    const push = vi.fn();
    const outbox: SyncOutbox = { pending, settle: async () => undefined };
    await expect(pushOutbox({ deviceId, outbox, source: { push }, isCurrentUser: () => false }, 'u1')).rejects.toBeInstanceOf(SyncUserChangedError);
    expect(pending).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('đổi tài khoản giữa hai lô: dừng trước lô sau, bản ghi còn lại không được gửi', async () => {
    const { outbox, settled } = memoryOutbox([rec(1), rec(2), rec(3)]);
    let current = 'u1';
    const sent: string[] = [];
    const source = {
      push: async (_d: string, r: SyncPushRecord[]) => {
        sent.push(...r.map((x) => x.id));
        current = 'u2'; // u1 đăng xuất, u2 đăng nhập trong lúc lô đầu đang gửi
        return pushResult(r.map((x) => result(x.id, {})));
      },
    };
    await expect(pushOutbox({ deviceId, outbox, source, isCurrentUser: (u) => u === current }, 'u1', 2)).rejects.toBeInstanceOf(SyncUserChangedError);
    expect(sent).toEqual(['r1', 'r2']);
    expect(settled.map((x) => x[0])).toEqual(['r1', 'r2']);
  });
});
