import { afterEach, describe, expect, it, vi } from 'vitest';
import { SYNC_RETRY_DELAYS_MS, classifySyncFailure, createSyncWorker } from './syncWorker';

function setup(online = true) {
  const runs: string[] = [];
  let release: (() => void) | null = null;
  let fail: unknown = null;
  let blocking = false;
  let net = online;
  const worker = createSyncWorker({
    now: () => 1000,
    isOnline: () => net,
    runOnce: async (userId) => {
      runs.push(userId);
      if (blocking) await new Promise<void>((r) => (release = r));
      if (fail) throw fail;
    },
  });
  return {
    worker,
    runs,
    block: () => (blocking = true),
    release: () => {
      blocking = false;
      release?.();
    },
    failWith: (e: unknown) => (fail = e),
    setOnline: (v: boolean) => (net = v),
  };
}

describe('syncWorker', () => {
  it('chưa có người học hoặc mất mạng: không chạy', async () => {
    const t = setup(false);
    await t.worker.request('appOpen');
    t.worker.setUser('u1');
    await t.worker.request('appOpen');
    expect(t.runs).toEqual([]);
    t.setOnline(true);
    await t.worker.request('reconnect');
    expect(t.runs).toEqual(['u1']);
    expect(t.worker.status()).toMatchObject({ running: false, lastSuccessAt: 1000, lastFailure: null });
  });

  it('không chạy chồng: gọi trong lúc chạy thì chạy thêm đúng một lần sau đó', async () => {
    const t = setup();
    t.worker.setUser('u1');
    t.block();
    const a = t.worker.request('appOpen');
    const b = t.worker.request('reconnect');
    const c = t.worker.request('manual');
    expect(b).toBe(a);
    expect(c).toBe(a);
    expect(t.worker.status().running).toBe(true);
    t.release();
    await a;
    expect(t.runs).toEqual(['u1', 'u1']);
    expect(t.worker.status().running).toBe(false);
  });

  it('lỗi: ghi nhóm lỗi, lần sau thành công thì xóa lỗi', async () => {
    const t = setup();
    t.worker.setUser('u1');
    t.failWith({ status: 0, code: 'NETWORK_ERROR' });
    await t.worker.request('interval');
    expect(t.worker.status()).toMatchObject({ lastFailure: 'offline', lastFailureAt: 1000, lastSuccessAt: null });
    t.failWith(null);
    await t.worker.request('manual');
    expect(t.worker.status()).toMatchObject({ lastFailure: null, lastSuccessAt: 1000 });
  });

  it('đổi người học: trạng thái về ban đầu; người nghe được báo', async () => {
    const t = setup();
    const seen: boolean[] = [];
    const off = t.worker.subscribe((s) => seen.push(s.running));
    t.worker.setUser('u1');
    await t.worker.request('appOpen');
    t.worker.setUser('u2');
    expect(t.worker.status().lastSuccessAt).toBeNull();
    off();
    await t.worker.request('appOpen');
    expect(seen).toEqual([false, true, true, false, false]);
    expect(t.runs).toEqual(['u1', 'u2']);
  });

  it('kết quả của người cũ không ghi vào trạng thái người mới', async () => {
    const t = setup();
    t.worker.setUser('u1');
    t.block();
    const p = t.worker.request('appOpen');
    t.worker.setUser('u2');
    t.release();
    await p;
    expect(t.worker.status().lastSuccessAt).toBeNull();
  });

  it('phân loại lỗi', () => {
    expect(classifySyncFailure({ status: 409, code: 'ONBOARDING_INCOMPLETE' })).toBe('onboarding');
    expect(classifySyncFailure({ status: 0 })).toBe('offline');
    expect(classifySyncFailure({ status: 500 })).toBe('server');
    expect(classifySyncFailure(new Error('x'))).toBe('unknown');
  });
});

describe('syncWorker thử lại sau thất bại', () => {
  afterEach(() => vi.useRealTimers());

  const make = (results: unknown[]) => {
    vi.useFakeTimers();
    const runs: number[] = [];
    const worker = createSyncWorker({
      now: () => Date.now(),
      isOnline: () => true,
      runOnce: async () => {
        runs.push(Date.now());
        const r = results.shift();
        if (r) throw r;
      },
    });
    return { worker, runs };
  };

  it('thất bại liên tiếp: thử lại sau 5s, 15s, 30s rồi dừng (chờ chu kỳ 5 phút)', async () => {
    const offline = { status: 0 };
    const { worker, runs } = make([offline, offline, offline, offline, offline]);
    worker.setUser('u');
    const start = Date.now();
    await worker.request('reconnect');
    for (const ms of [...SYNC_RETRY_DELAYS_MS, 600_000]) await vi.advanceTimersByTimeAsync(ms);
    expect(runs.map((t) => t - start)).toEqual([0, 5_000, 20_000, 50_000]);
    expect(worker.status().lastFailure).toBe('offline');
  });

  it('thử lại thành công thì ngừng; lần thất bại sau bắt đầu lại từ 5s', async () => {
    const { worker, runs } = make([{ status: 503 }, null, { status: 0 }, null]);
    worker.setUser('u');
    const start = Date.now();
    await worker.request('reconnect');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(worker.status().lastFailure).toBeNull();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(runs).toHaveLength(2);
    await worker.request('interval');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(runs.map((t) => t - start)).toEqual([0, 5_000, 65_000, 70_000]);
  });

  it('không chạy chồng và không hẹn hai lượt; đổi người học thì hủy lượt hẹn; onboarding không thử lại', async () => {
    const { worker, runs } = make([{ status: 0 }, { status: 0 }]);
    worker.setUser('u');
    await worker.request('reconnect');
    await worker.request('manual');
    expect(runs).toHaveLength(2);
    worker.setUser('v');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(runs).toHaveLength(2);

    const b = make([{ status: 409, code: 'ONBOARDING_INCOMPLETE' }]);
    b.worker.setUser('u');
    await b.worker.request('appOpen');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(b.runs).toHaveLength(1);
  });
});
