import { describe, expect, it } from 'vitest';
import { readOwnSnapshot, refreshWithSnapshot, showsStaleNotice, type SnapshotState, type SnapshotStore } from './snapshot';

function memoryStore<T>(initial: Record<string, T> = {}): SnapshotStore<T> & { data: Record<string, T> } {
  const data = { ...initial };
  return {
    data,
    load: async (u) => data[u] ?? null,
    save: async (u, v) => void (data[u] = v),
    clear: async () => Object.keys(data).forEach((k) => delete data[k]),
  };
}

async function run<T>(input: Omit<Parameters<typeof refreshWithSnapshot<T>>[0], 'emit'>) {
  const states: SnapshotState<T>[] = [];
  await refreshWithSnapshot({ ...input, emit: (s) => states.push(s) });
  return states;
}

describe('refreshWithSnapshot', () => {
  it('hiện ảnh chụp trước rồi dữ liệu mới, lưu ảnh chụp mới', async () => {
    const store = memoryStore({ u1: 'old' });
    const states = await run({ userId: 'u1', store, fetch: async () => 'new', online: true });
    expect(states[0]).toEqual({ data: 'old', stale: true, loading: true, error: null });
    expect(states.at(-1)).toEqual({ data: 'new', stale: false, loading: false, error: null });
    expect(store.data.u1).toBe('new');
  });

  it('offline có ảnh chụp: dữ liệu cũ, không báo lỗi, không gọi fetch', async () => {
    let called = false;
    const states = await run({ userId: 'u1', store: memoryStore({ u1: 'old' }), fetch: async () => ((called = true), 'x'), online: false });
    expect(called).toBe(false);
    expect(states.at(-1)).toEqual({ data: 'old', stale: true, loading: false, error: null });
  });

  it('offline không có ảnh chụp: trạng thái offline', async () => {
    const states = await run({ userId: 'u1', store: memoryStore<string>(), fetch: async () => 'x', online: false });
    expect(states.at(-1)).toEqual({ data: null, stale: false, loading: false, error: 'offline' });
  });

  it('lỗi mạng giữ ảnh chụp; lỗi khác báo unknown', async () => {
    const net = await run({ userId: 'u1', store: memoryStore({ u1: 'old' }), fetch: () => Promise.reject({ status: 0 }), online: true });
    expect(net.at(-1)).toEqual({ data: 'old', stale: true, loading: false, error: 'network' });
    const other = await run({ userId: 'u1', store: memoryStore<string>(), fetch: () => Promise.reject({ status: 503 }), online: true });
    expect(other.at(-1)).toEqual({ data: null, stale: false, loading: false, error: 'unknown' });
  });

  it('ảnh chụp của người khác không dùng; kho hỏng không làm hỏng màn', async () => {
    const states = await run({ userId: 'u2', store: memoryStore({ u1: 'old' }), fetch: async () => 'new', online: true });
    expect(states[0]!.data).toBeNull();
    const broken: SnapshotStore<string> = { load: () => Promise.reject(new Error('db')), save: () => Promise.reject(new Error('db')), clear: async () => undefined };
    const s = await run({ userId: 'u1', store: broken, fetch: async () => 'new', online: true });
    expect(s.at(-1)!.data).toBe('new');
  });

  it('làm mới lần sau giữ dữ liệu đang hiển thị', async () => {
    const states = await run({ userId: 'u1', store: memoryStore<string>(), fetch: () => Promise.reject({ status: 0 }), online: true, current: 'shown' });
    expect(states.at(-1)).toEqual({ data: 'shown', stale: true, loading: false, error: 'network' });
  });
});

describe('readOwnSnapshot', () => {
  const parse = (raw: unknown) => (typeof raw === 'string' ? raw : null);
  it('chỉ trả ảnh chụp đúng userId và đúng dạng', () => {
    expect(readOwnSnapshot({ userId: 'u1', value: 'v' }, 'u1', parse)).toBe('v');
    expect(readOwnSnapshot({ userId: 'u1', value: 'v' }, 'u2', parse)).toBeNull();
    expect(readOwnSnapshot({ userId: 'u1', value: 3 }, 'u1', parse)).toBeNull();
    expect(readOwnSnapshot('junk', 'u1', parse)).toBeNull();
  });
});

describe('showsStaleNotice (banner dữ liệu cũ)', () => {
  it('đang tải lại có ảnh chụp: không báo, chỉ là dữ liệu tạm', async () => {
    const states = await run({ userId: 'u1', store: memoryStore({ u1: 'old' }), fetch: async () => 'new', online: true });
    expect(states[0]).toMatchObject({ stale: true, loading: true });
    expect(showsStaleNotice(states[0]!)).toBe(false);
  });

  it('tải xong thành công: không báo', async () => {
    const states = await run({ userId: 'u1', store: memoryStore({ u1: 'old' }), fetch: async () => 'new', online: true });
    expect(showsStaleNotice(states.at(-1)!)).toBe(false);
  });

  it('tải lỗi nhưng có ảnh chụp: báo sau khi tải xong, không báo trong lúc tải', async () => {
    const states = await run({
      userId: 'u1',
      store: memoryStore({ u1: 'old' }),
      fetch: async () => {
        throw new Error('boom');
      },
      online: true,
    });
    expect(states.slice(0, -1).some(showsStaleNotice)).toBe(false);
    expect(states.at(-1)).toMatchObject({ data: 'old', stale: true, loading: false, error: 'unknown' });
    expect(showsStaleNotice(states.at(-1)!)).toBe(true);
  });

  it('mất mạng có ảnh chụp: báo ngay vì không có lần tải nào đang chạy', async () => {
    const states = await run({ userId: 'u1', store: memoryStore({ u1: 'old' }), fetch: async () => 'x', online: false });
    expect(states.every(showsStaleNotice)).toBe(true);
  });
});
