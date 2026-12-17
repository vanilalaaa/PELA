import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDevMockSettings } from '../../../core/infrastructure/mock';
import { createMemoryKeyValueStore } from '../../../core/infrastructure/storage/keyValueStore';
import { createMockSocialRepository } from './MockSocialRepository';

const SELF = '6f1c2a3b-0000-4000-8000-000000000001';
const id = (n: number) => `6f1c2a3b-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;

beforeEach(() => {
  vi.useFakeTimers();
  useDevMockSettings.getState().setMode('normal');
});
afterEach(() => vi.useRealTimers());

async function run<T>(p: Promise<T>): Promise<T> {
  const settled = p.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  await vi.runAllTimersAsync();
  const r = await settled;
  if (!r.ok) throw r.error;
  return r.value;
}
const repo = () => createMockSocialRepository(createMemoryKeyValueStore());

describe('MockSocialRepository (API-14)', () => {
  it('tìm không dấu; loại mình, đình chỉ, chờ xoá, người đã chặn nhau và người mình đã chặn', async () => {
    const r = repo();
    expect((await run(r.searchUsers('dao'))).map((u) => u.username)).toEqual(['daodang']);
    const all = (await run(r.searchUsers('a'))).map((u) => u.userId);
    expect(all).not.toContain(SELF);
    for (const n of [12, 13, 14, 8, 9]) expect(all).not.toContain(id(n));
  });

  it('gửi lời mời: trùng → 409 REQUEST_PENDING; thành công → outgoing', async () => {
    const r = repo();
    expect(await run(r.sendRequest(id(10)))).toMatchObject({ relation: 'outgoing' });
    await expect(run(r.sendRequest(id(10)))).rejects.toMatchObject({ status: 409, code: 'REQUEST_PENDING' });
    expect((await run(r.getPublicProfile(id(10)))).relation).toBe('outgoing');
  });

  it('gửi cho người đã gửi cho mình = chấp nhận, không tạo lời mời thứ hai', async () => {
    const r = repo();
    expect(await run(r.sendRequest(id(4)))).toEqual({ relation: 'friend', requestId: null });
    const reqs = await run(r.listRequests());
    expect(reqs.incoming.map((x) => x.user.userId)).toEqual([id(5)]);
    expect(reqs.outgoing.some((x) => x.user.userId === id(4))).toBe(false);
    expect((await run(r.listFriends())).map((f) => f.userId)).toContain(id(4));
  });

  it('chấp nhận / từ chối / hủy lời mời', async () => {
    const r = repo();
    const { incoming, outgoing } = await run(r.listRequests());
    await run(r.respondRequest(incoming[0]!.requestId, true));
    await run(r.respondRequest(incoming[1]!.requestId, false));
    await run(r.cancelRequest(outgoing[0]!.requestId));
    expect((await run(r.listFriends())).map((f) => f.userId)).toContain(incoming[0]!.user.userId);
    const after = await run(r.listRequests());
    expect(after.incoming).toEqual([]);
    expect(after.outgoing).toHaveLength(1);
  });

  it('chặn: xóa kết bạn + lời mời hai phía, hồ sơ → 404, vào danh sách chặn; bỏ chặn không khôi phục bạn', async () => {
    const r = repo();
    await run(r.block(id(2)));
    await run(r.block(id(4)));
    expect((await run(r.listFriends())).map((f) => f.userId)).not.toContain(id(2));
    expect((await run(r.listRequests())).incoming.map((x) => x.user.userId)).not.toContain(id(4));
    await expect(run(r.getPublicProfile(id(2)))).rejects.toMatchObject({ status: 404 });
    expect((await run(r.listBlocked())).map((b) => b.userId)).toContain(id(2));
    await run(r.unblock(id(2)));
    expect((await run(r.listFriends())).map((f) => f.userId)).not.toContain(id(2));
    expect((await run(r.getPublicProfile(id(2)))).relation).toBe('none');
  });

  it('hồ sơ công khai không có email, sao, số bạn; người đã chặn mình → 404', async () => {
    const r = repo();
    const p = await run(r.getPublicProfile(id(5)));
    expect(Object.keys(p).sort()).toEqual(
      ['avatarUrl', 'cefrLevel', 'currentStreak', 'displayedBadges', 'fullName', 'relation', 'requestId', 'userId', 'username'].sort(),
    );
    await expect(run(r.getPublicProfile(id(14)))).rejects.toMatchObject({ status: 404 });
  });

  it('báo cáo: "Khác" thiếu ghi chú → 422; đang có báo cáo mở → 409 REPORT_ALREADY_OPEN', async () => {
    const r = repo();
    await expect(run(r.report({ reportId: 'a', targetId: id(10), reason: 'other', note: ' ' }))).rejects.toMatchObject({ status: 422 });
    await run(r.report({ reportId: 'b', targetId: id(10), reason: 'spam', note: null }));
    await expect(run(r.report({ reportId: 'c', targetId: id(10), reason: 'spam', note: null }))).rejects.toMatchObject({
      status: 409,
      code: 'REPORT_ALREADY_OPEN',
    });
  });
});
