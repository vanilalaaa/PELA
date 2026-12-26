import { describe, expect, it, vi } from 'vitest';
import { AUTO_REFRESH_MIN_INTERVAL_MS, createAutoRefresh, createRefreshGate, dataVersion, markDataChanged, shouldAutoRefresh } from './autoRefresh';

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe('giới hạn tải lại tự động', () => {
  it('vừa tải xong thì còn mới tới hết khoảng giới hạn; mỗi khóa riêng', () => {
    const c = clock();
    const gate = createRefreshGate(c.now);
    expect(gate.isFresh('friends')).toBe(false);
    gate.markLoaded('friends');
    c.advance(AUTO_REFRESH_MIN_INTERVAL_MS - 1);
    expect(gate.isFresh('friends')).toBe(true);
    expect(gate.isFresh('home')).toBe(false);
    c.advance(1);
    expect(gate.isFresh('friends')).toBe(false);
  });

  it('push vừa đến (server có thay đổi): lần tự động kế tiếp không bị giới hạn', async () => {
    const c = clock();
    const gate = createRefreshGate(c.now);
    gate.markLoaded('friends');
    markDataChanged();
    expect(gate.isFresh('friends')).toBe(false);
    gate.markLoaded('friends');
    expect(gate.isFresh('friends')).toBe(true);

    const load = vi.fn(async () => true);
    const r = createAutoRefresh(c.now);
    await r.auto(load);
    markDataChanged();
    await r.auto(load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('push đến giữa lúc đang tải: dữ liệu vừa lấy không được coi là mới', async () => {
    const c = clock();
    const gate = createRefreshGate(c.now);
    const since = dataVersion();
    markDataChanged();
    gate.markLoaded('friends', since);
    expect(gate.isFresh('friends')).toBe(false);

    const r = createAutoRefresh(c.now);
    let finish: (ok: boolean) => void = () => undefined;
    const slow = vi.fn(() => new Promise<boolean>((res) => (finish = res)));
    const pending = r.auto(slow);
    markDataChanged();
    finish(true);
    await pending;
    const load = vi.fn(async () => true);
    await r.auto(load);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('quên một khóa hoặc tất cả (đăng xuất)', () => {
    const gate = createRefreshGate(clock().now);
    gate.markLoaded('a');
    gate.markLoaded('b');
    gate.forget('a');
    expect([gate.isFresh('a'), gate.isFresh('b')]).toEqual([false, true]);
    gate.forget();
    expect(gate.isFresh('b')).toBe(false);
  });
});

describe('màn có ảnh chụp: có tải lại tự động không', () => {
  it('chưa tải gần đây: tải, không cần đọc ảnh chụp', async () => {
    const cleared = vi.fn(async () => false);
    expect(await shouldAutoRefresh(false, cleared)).toBe(true);
    expect(cleared).not.toHaveBeenCalled();
  });

  it('vừa tải: chỉ tải khi ảnh chụp đã bị xóa (vừa có thao tác ghi)', async () => {
    expect(await shouldAutoRefresh(true, async () => false)).toBe(false);
    expect(await shouldAutoRefresh(true, async () => true)).toBe(true);
  });

  it('đọc ảnh chụp lỗi: tải cho chắc', async () => {
    expect(await shouldAutoRefresh(true, async () => Promise.reject(new Error('db')))).toBe(true);
  });
});

describe('tải lại màn không có ảnh chụp', () => {
  it('focus lần đầu thì tải; focus lại hoặc về từ nền trong khoảng giới hạn thì bỏ qua; hết hạn thì tải', async () => {
    const c = clock();
    const load = vi.fn(async () => true);
    const r = createAutoRefresh(c.now);
    await r.auto(load);
    c.advance(1000);
    await r.auto(load);
    expect(load).toHaveBeenCalledTimes(1);
    c.advance(AUTO_REFRESH_MIN_INTERVAL_MS);
    await r.auto(load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('làm mới chủ động luôn tải', async () => {
    const load = vi.fn(async () => true);
    const r = createAutoRefresh(clock().now);
    await r.auto(load);
    await r.force(load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('tải không được (false hoặc lỗi): lần tự động sau vẫn tải', async () => {
    const load = vi.fn<() => Promise<boolean>>().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(true);
    const r = createAutoRefresh(clock().now);
    await r.auto(load);
    await expect(r.auto(load)).resolves.toBeUndefined();
    await r.auto(load);
    await r.auto(load);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('đang tải thì dùng chung lần đang chạy', async () => {
    let release!: () => void;
    const load = vi.fn(() => new Promise<boolean>((resolve) => (release = () => resolve(true))));
    const r = createAutoRefresh(clock().now);
    const a = r.auto(load);
    const b = r.force(load);
    release();
    await Promise.all([a, b]);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
