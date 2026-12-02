import { describe, expect, it, vi } from 'vitest';
import { prepareLogout } from './logoutFlow';

describe('prepareLogout (BR-13)', () => {
  it('có mạng: đồng bộ trước; outbox trống → clear', async () => {
    let left = 2;
    const syncPending = vi.fn(async () => {
      left = 0;
    });
    expect(await prepareLogout({ online: true, pendingCount: async () => left, syncPending })).toEqual({ kind: 'clear' });
    expect(syncPending).toHaveBeenCalledOnce();
  });

  it('còn bản ghi sau khi đồng bộ → pending kèm số lượng', async () => {
    expect(await prepareLogout({ online: true, pendingCount: async () => 3, syncPending: async () => undefined })).toEqual({
      kind: 'pending',
      count: 3,
    });
  });

  it('offline: không gọi đồng bộ, báo số bản ghi chờ', async () => {
    const syncPending = vi.fn(async () => undefined);
    expect(await prepareLogout({ online: false, pendingCount: async () => 1, syncPending })).toEqual({ kind: 'pending', count: 1 });
    expect(syncPending).not.toHaveBeenCalled();
  });

  it('đồng bộ lỗi vẫn đếm lại; không đếm được → coi như còn bản ghi', async () => {
    expect(await prepareLogout({ online: true, pendingCount: async () => 0, syncPending: async () => Promise.reject(new Error('x')) })).toEqual({
      kind: 'clear',
    });
    expect(
      await prepareLogout({ online: false, pendingCount: async () => Promise.reject(new Error('db')), syncPending: async () => undefined }),
    ).toEqual({ kind: 'pending', count: null });
  });
});
