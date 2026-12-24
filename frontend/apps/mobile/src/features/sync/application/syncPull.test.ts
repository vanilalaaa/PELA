import { describe, expect, it } from 'vitest';
import { APPLIED_TABLES, pullChanges, type ApplyPageInput, type SyncLocalStore, type SyncPullState } from './syncPull';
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

  it('nháp Writing chưa áp ở bước này', () => {
    expect(APPLIED_TABLES).not.toContain('writingDraft');
    expect(APPLIED_TABLES).toHaveLength(10);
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
});
