import { describe, expect, it } from 'vitest';
import { SyncUserChangedError } from './syncPush';
import { APPLIED_TABLES, pullChanges, withDailyGoal, type ApplyPageInput, type SyncLocalStore, type SyncPullState } from './syncPull';
import { SYNC_TABLES, type SyncChanges, type SyncConfig, type SyncPullPage } from './syncPullTypes';

const ME = 'u-1';
const CONFIG = { version: 'c1', values: {} } as unknown as SyncConfig;

const empty = (): SyncChanges => Object.fromEntries(SYNC_TABLES.map((t) => [t, { created: [], updated: [], deleted: [] }])) as unknown as SyncChanges;
const page = (cursor: string, over: Partial<SyncPullPage> = {}): SyncPullPage => ({ cursor, hasMore: false, reset: false, config: null, changes: empty(), ...over });

function memoryStore(initial: SyncPullState | null = null, failOn?: number) {
  let state = initial;
  const applied: ApplyPageInput[] = [];
  const store: SyncLocalStore = {
    readState: async () => state,
    applyPage: async (input) => {
      if (failOn !== undefined && applied.length === failOn) throw new Error('disk full');
      applied.push(input);
      state = input.next;
    },
  };
  return { store, applied, state: () => state };
}

function source(pages: SyncPullPage[]) {
  const calls: (string | null)[] = [];
  return { calls, pull: async (since: string | null) => (calls.push(since), pages.shift()!) };
}

describe('pullChanges', () => {
  it('lần đầu: không gửi since, xóa bảng trước khi áp, lưu cursor và config', async () => {
    const { store, applied, state } = memoryStore();
    const src = source([page('c1', { config: CONFIG })]);
    const out = await pullChanges({ source: src, store }, ME);
    expect(src.calls).toEqual([null]);
    expect(applied[0]).toMatchObject({ wipe: true, tables: APPLIED_TABLES });
    expect(state()).toEqual({ userId: ME, cursor: 'c1', config: CONFIG });
    expect(out).toMatchObject({ pages: 1, wiped: true, hasMore: false });
  });

  it('áp đủ 11 bảng, kể cả nháp Writing', () => {
    expect(APPLIED_TABLES).toContain('writingDraft');
    expect(APPLIED_TABLES).toHaveLength(11);
  });

  it('kéo tiếp: gửi cursor đã lưu, không xóa; config null thì giữ bản cũ', async () => {
    const { store, applied, state } = memoryStore({ userId: ME, cursor: 'c1', config: CONFIG });
    const src = source([page('c2')]);
    await pullChanges({ source: src, store }, ME);
    expect(src.calls).toEqual(['c1']);
    expect(applied[0]!.wipe).toBe(false);
    expect(state()).toEqual({ userId: ME, cursor: 'c2', config: CONFIG });
  });

  it('hasMore: kéo tới hết, mỗi trang một lần ghi; chỉ trang đầu xóa', async () => {
    const { store, applied } = memoryStore();
    const src = source([page('c1', { hasMore: true }), page('c2', { hasMore: true }), page('c3')]);
    const out = await pullChanges({ source: src, store }, ME);
    expect(src.calls).toEqual([null, 'c1', 'c2']);
    expect(applied.map((a) => a.wipe)).toEqual([true, false, false]);
    expect(out.pages).toBe(3);
  });

  it('reset: xóa bảng rồi áp, kể cả giữa chừng', async () => {
    const { store, applied } = memoryStore({ userId: ME, cursor: 'old', config: null });
    await pullChanges({ source: source([page('c1', { reset: true, hasMore: true }), page('c2')]), store }, ME);
    expect(applied.map((a) => a.wipe)).toEqual([true, false]);
  });

  it('máy đang giữ dữ liệu của tài khoản khác: kéo toàn bộ và xóa trước', async () => {
    const { store, applied, state } = memoryStore({ userId: 'u-other', cursor: 'cx', config: CONFIG });
    const src = source([page('c1')]);
    await pullChanges({ source: src, store }, ME);
    expect(src.calls).toEqual([null]);
    expect(applied[0]!.wipe).toBe(true);
    expect(state()).toEqual({ userId: ME, cursor: 'c1', config: null });
  });

  it('lỗi mạng ở trang 2: trang 1 đã lưu, lỗi ném ra; lần sau tiếp từ cursor trang 1', async () => {
    const { store, state } = memoryStore();
    const failing = { pull: async (since: string | null) => (since === null ? page('c1', { hasMore: true }) : Promise.reject(new Error('offline'))) };
    await expect(pullChanges({ source: failing, store }, ME)).rejects.toThrow('offline');
    expect(state()?.cursor).toBe('c1');
  });

  it('ghi trang lỗi: cursor không đổi', async () => {
    const { store, state } = memoryStore({ userId: ME, cursor: 'c1', config: null }, 0);
    await expect(pullChanges({ source: source([page('c2')]), store }, ME)).rejects.toThrow('disk full');
    expect(state()?.cursor).toBe('c1');
  });

  it('chạm giới hạn trang: dừng, báo hasMore', async () => {
    const { store } = memoryStore();
    const out = await pullChanges({ source: source([page('c1', { hasMore: true }), page('c2', { hasMore: true })]), store }, ME, 2);
    expect(out).toMatchObject({ pages: 2, hasMore: true });
  });

  it('đọc dòng được bảo vệ mỗi trang và chuyển cho store', async () => {
    const { store, applied } = memoryStore();
    const ids = { lessonProgress: new Set(['p1']) };
    await pullChanges({ source: source([page('c1')]), store, protectedIds: async () => ids }, ME);
    expect(applied[0]!.protectedIds).toBe(ids);
  });

  it('đổi tài khoản giữa hai trang: dừng, không áp trang của người sau dưới tên người trước (SEC-4)', async () => {
    const { store, applied } = memoryStore();
    let current = ME;
    const pages = [page('c1', { hasMore: true }), page('c2')];
    const src = { pull: async () => { const p = pages.shift()!; if (pages.length === 0) current = 'u-2'; return p; } };
    // Trang 2 tới sau khi người khác đăng nhập: không áp.
    await expect(pullChanges({ source: src, store, isCurrentUser: (u) => u === current }, ME)).rejects.toBeInstanceOf(SyncUserChangedError);
    expect(applied.map((a) => a.next.cursor)).toEqual(['c1']);
  });

  it('không còn là người đang đăng nhập: không gọi pull', async () => {
    const { store } = memoryStore();
    const src = source([page('c1')]);
    await expect(pullChanges({ source: src, store, isCurrentUser: () => false }, ME)).rejects.toBeInstanceOf(SyncUserChangedError);
    expect(src.calls).toEqual([]);
  });

});

describe('ghi mục tiêu phút học vào config trên máy (Hồ sơ học tập)', () => {
  const values = (goal: SyncConfig['values']['dailyGoalMinutes']) => ({ dailySizeByMinutes: { '10': 10, '20': 15 }, dailyGoalMinutes: goal }) as unknown as SyncConfig['values'];
  const saved: SyncPullState = { userId: ME, cursor: 'c5', config: { version: 'v-goal-20', values: values(20) } };

  it('chỉ đổi dailyGoalMinutes, giữ version và cursor; người khác hoặc chưa có config thì không đổi', () => {
    expect(withDailyGoal(saved, ME, 10)).toEqual({ userId: ME, cursor: 'c5', config: { version: 'v-goal-20', values: values(10) } });
    expect(withDailyGoal(saved, 'u-other', 10)).toBeNull();
    expect(withDailyGoal({ ...saved, config: null }, ME, 10)).toBeNull();
    expect(withDailyGoal(null, ME, 10)).toBeNull();
  });

  it('lần kéo sau: server gửi config mới (version đổi theo mục tiêu) thì đè giá trị vừa ghi', async () => {
    const { store, state } = memoryStore(withDailyGoal(saved, ME, 10));
    const server = { version: 'v-goal-30', values: values(30) } as SyncConfig;
    await pullChanges({ source: source([page('c6', { config: server })]), store }, ME);
    expect(state()?.config).toEqual(server);
  });

  it('lần kéo không kèm config (chưa đổi): giữ giá trị vừa ghi', async () => {
    const { store, state } = memoryStore(withDailyGoal(saved, ME, 10));
    await pullChanges({ source: source([page('c6')]), store }, ME);
    expect(state()?.config?.values.dailyGoalMinutes).toBe(10);
  });
});
