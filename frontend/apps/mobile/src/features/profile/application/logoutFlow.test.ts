import { describe, expect, it, vi } from 'vitest';
import { combineOutboxes, learnerOutboxes, pendingParts, prepareLogout } from './logoutFlow';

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

describe('combineOutboxes (Lesson + Listening)', () => {
  it('cộng số bản ghi chờ của mọi nguồn, nên còn bài nghe chưa gửi thì vẫn cảnh báo', async () => {
    const deps = combineOutboxes([
      { pendingCount: async () => 0, syncPending: async () => undefined },
      { pendingCount: async () => 2, syncPending: async () => undefined },
    ]);
    expect(await prepareLogout({ online: false, ...deps })).toEqual({ kind: 'pending', count: 2 });
  });

  it('có mạng thì đồng bộ cả hai nguồn; một nguồn lỗi không chặn nguồn kia', async () => {
    let lesson = 1;
    let listening = 1;
    const deps = combineOutboxes([
      { pendingCount: async () => lesson, syncPending: async () => Promise.reject(new Error('x')) },
      {
        pendingCount: async () => listening,
        syncPending: async () => {
          listening = 0;
        },
      },
    ]);
    expect(await prepareLogout({ online: true, ...deps })).toEqual({ kind: 'pending', count: 1 });
    lesson = 0;
    expect(await prepareLogout({ online: true, ...deps })).toEqual({ kind: 'clear' });
  });

  it('không đếm được một nguồn thì coi là còn bản ghi', async () => {
    const deps = combineOutboxes([
      { pendingCount: async () => 0, syncPending: async () => undefined },
      { pendingCount: async () => Promise.reject(new Error('db')), syncPending: async () => undefined },
    ]);
    expect(await prepareLogout({ online: false, ...deps })).toEqual({ kind: 'pending', count: null });
  });
});

describe('learnerOutboxes (BR-13)', () => {
  const owner = (n: number) => ({ pendingCount: async () => n, syncPending: vi.fn(async () => undefined) });

  it('một báo lỗi đang chờ vẫn làm hộp đăng xuất cảnh báo', async () => {
    const reports = { pendingReportCount: async () => 1, syncPendingReports: vi.fn(async () => undefined) };
    const deps = learnerOutboxes('u1', { lesson: owner(0), listening: owner(0), challenge: owner(0), settings: reports });
    expect(await prepareLogout({ online: false, ...deps })).toEqual({
      kind: 'pending',
      count: 1,
      kinds: { lesson: 0, listening: 0, challenge: 0, report: 1 },
    });
  });

  it('đếm theo từng loại: bài học, bài nghe, thử thách, báo lỗi', async () => {
    const reports = { pendingReportCount: async () => 2, syncPendingReports: vi.fn(async () => undefined) };
    const deps = learnerOutboxes('u1', { lesson: owner(1), listening: owner(0), challenge: owner(3), settings: reports });
    const check = await prepareLogout({ online: false, ...deps });
    expect(check).toMatchObject({ kind: 'pending', count: 6, kinds: { lesson: 1, listening: 0, challenge: 3, report: 2 } });
    if (check.kind === 'pending' && check.kinds) {
      expect(pendingParts(check.kinds)).toEqual([
        { kind: 'lesson', count: 1 },
        { kind: 'challenge', count: 3 },
        { kind: 'report', count: 2 },
      ]);
    }
  });

  it('không đếm được theo loại thì vẫn cảnh báo, chỉ bỏ phần liệt kê', async () => {
    const check = await prepareLogout({ online: false, pendingCount: async () => 2, syncPending: async () => undefined, pendingKinds: async () => Promise.reject(new Error('db')) });
    expect(check).toEqual({ kind: 'pending', count: 2 });
  });

  it('có mạng: đồng bộ cả bốn nguồn, kể cả báo lỗi', async () => {
    const o = { lesson: owner(0), listening: owner(0), challenge: owner(0) };
    const reports = { pendingReportCount: async () => 0, syncPendingReports: vi.fn(async () => undefined) };
    const deps = learnerOutboxes('u1', { ...o, settings: reports });
    expect(await prepareLogout({ online: true, ...deps })).toEqual({ kind: 'clear' });
    expect(reports.syncPendingReports).toHaveBeenCalledWith('u1');
    expect(o.lesson.syncPending).toHaveBeenCalledWith('u1');
    expect(o.challenge.syncPending).toHaveBeenCalledWith('u1');
  });
});
