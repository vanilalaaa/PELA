import { describe, expect, it } from 'vitest';
import { classifySyncFailure, createSyncWorker } from './syncWorker';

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
