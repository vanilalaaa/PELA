import { Q } from '@nozbe/watermelondb';
import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../core/infrastructure/fakeServer';
import { learningModel } from '../../../core/infrastructure/fakeServer/learningModel';
import type { Outbox } from '../../../core/infrastructure/database/models';
import { createApiClient } from '../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../core/infrastructure/http/tokenStore';
import type { CefrLevel } from '../../../domain/types';
import { createTestDatabase } from '../../../test/createTestDatabase';
import { applyDraftSyncFate, createWritingDraftUseCases } from '../../writing/application';
import { createWatermelonDraftSyncState } from '../../writing/infrastructure/draftOutbox';
import { writingDraftModel } from '../../writing/infrastructure/mock/writingDraftModel';
import { createWatermelonWritingDraftStore } from '../../writing/infrastructure/WatermelonWritingDraftStore';
import { DRAFT_COPY_KEPT } from '../application/draftSync';
import { createSyncOutbox } from '../application/outboxRecords';
import { pullChanges } from '../application/syncPull';
import { SyncUserChangedError, pushOutbox } from '../application/syncPush';
import { createApiSyncPullSource } from './ApiSyncPullSource';
import { createApiSyncPushSource } from './ApiSyncPushSource';
import { registerSyncPullHandlers } from './mock/syncPullHandlers';
import { registerSyncPushHandlers } from './mock/syncPushHandlers';
import { readDraftAcks } from './WatermelonDraftAcks';
import { createWatermelonOutboxRows } from './WatermelonOutboxRows';
import { createWatermelonSyncRejections } from './WatermelonSyncRejections';
import { createWatermelonSyncStore } from './WatermelonSyncStore';

const A = '6f1c2a3b-0000-4000-8000-00000000000a';
const B = '6f1c2a3b-0000-4000-8000-00000000000b';

async function setup() {
  let clock = Date.parse('2026-12-25T03:00:00Z');
  const tick = (ms = 60_000) => (clock += ms);
  const server = createFakeServer({ now: () => clock });
  // Đổi cấp thì cursor cũ không dùng được: server kéo lại toàn bộ (`reset`).
  let level: CefrLevel = 'A1';
  const setLevel = (next: CefrLevel) => (level = next);
  registerSyncPullHandlers(server, { model: learningModel(server), learnerLevel: () => level });
  registerSyncPushHandlers(server);
  const serverDrafts = writingDraftModel(server);
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  const db = createTestDatabase();
  const getDb = async () => db;
  let n = 0;
  const ids = { newId: () => `d0000000-0000-4000-8000-${String(++n).padStart(12, '0')}` };
  const drafts = createWritingDraftUseCases(createWatermelonWritingDraftStore(getDb), ids, () => new Date(clock));
  const rejections = createWatermelonSyncRejections(getDb);
  const noop = async () => undefined;
  const outbox = createSyncOutbox(
    createWatermelonOutboxRows(getDb),
    { lesson: noop, challenge: noop, listening: noop, report: noop, writingDraft: (u, sent, fate) => applyDraftSyncFate(createWatermelonDraftSyncState(getDb), { ids, now: () => new Date(clock), submittedText: async () => null }, u, sent, fate) },
    rejections,
  );
  let signedIn = A;
  const pushDeps = { source: createApiSyncPushSource(client), outbox, deviceId: { get: async () => 'device-1' }, isCurrentUser: (u: string) => u === signedIn };
  const apiPull = createApiSyncPullSource(client);
  // Test chỉnh cỡ trang và chen việc (vd. đổi tài khoản) trước lần gọi pull thứ n.
  const pulls = { limit: undefined as number | undefined, before: null as ((call: number) => Promise<void>) | null, calls: 0 };
  const source = {
    pull: async (since: string | null) => {
      pulls.calls += 1;
      await pulls.before?.(pulls.calls);
      return apiPull.pull(since, pulls.limit);
    },
  };
  const pullDeps = { source, isCurrentUser: (u: string) => u === signedIn, store: createWatermelonSyncStore(getDb, { newId: ids.newId, now: () => new Date(clock), notices: rejections }) };
  const signIn = async (u: string) => {
    signedIn = u;
    await tokenStore.set(server.sessions.issue(u));
  };
  await signIn(A);
  const sync = async (u = signedIn) => {
    const pushed = await pushOutbox(pushDeps, u);
    await pullChanges(pullDeps, u);
    return pushed;
  };
  const outboxRows = async (u: string) =>
    (await db.get<Outbox>('outbox').query(Q.where('user_id', u), Q.where('entity_table', 'writing_draft')).fetch()).map((o) => ({ id: o.entityId, op: o.operation, status: o.status }));
  // Chỉ kéo về (chưa gửi), như khi lượt kéo chạy lúc lệnh xóa còn nằm trong outbox.
  const pullOnly = (u = signedIn) => pullChanges(pullDeps, u);
  return { server, serverDrafts, db, drafts, rejections, sync, pullOnly, signIn, tick, outboxRows, pulls, setLevel };
}

describe('đồng bộ nháp Writing (UC-14, K31)', () => {
  it('sửa trên máy lúc offline rồi đồng bộ: server có bản mới nhất, outbox rỗng, nhớ bản đã xác nhận', async () => {
    const { serverDrafts, drafts, db, sync, tick, outboxRows } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'My first');
    tick();
    await drafts.saveDraft({ ...d, title: 'Day one' }, 'My first draft');
    expect(await outboxRows(A)).toEqual([{ id: d.draftId, op: 'update', status: 'pending' }]);
    await sync();
    expect(serverDrafts.list(A)).toMatchObject([{ id: d.draftId, text: 'My first draft', title: 'Day one', promptSource: 'freeform' }]);
    expect(await outboxRows(A)).toEqual([]);
    expect((await readDraftAcks(db, A))[d.draftId]?.updatedAt).toBe(serverDrafts.list(A)[0]!.updatedAt);
    // Pull lại không đổi nháp, không tạo bản sao.
    expect((await drafts.listDrafts(A)).map((x) => [x.draftId, x.text, x.title])).toEqual([[d.draftId, 'My first draft', 'Day one']]);
  });

  it('máy mới hơn: server nhận, không xung đột', async () => {
    const { serverDrafts, drafts, sync, tick } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'v1');
    await sync();
    tick();
    const [local] = await drafts.listDrafts(A);
    await drafts.saveDraft(local!, 'v2 on phone');
    await sync();
    expect(serverDrafts.list(A)[0]!.text).toBe('v2 on phone');
    expect(serverDrafts.conflicts()).toEqual([]);
    expect(d.draftId).toBe(serverDrafts.list(A)[0]!.id);
  });

  it('server mới hơn khi máy còn bản sửa chờ gửi: máy thắng (giờ server), bản server cũ giữ ở sync_conflict, không bản sao', async () => {
    const { serverDrafts, drafts, rejections, sync, tick } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'v1');
    await sync();
    tick();
    serverDrafts.editElsewhere(A, d.draftId, 'v2 on tablet');
    tick();
    const [local] = await drafts.listDrafts(A);
    await drafts.saveDraft(local!, 'v2 on phone');
    await sync();
    expect(serverDrafts.list(A)[0]!.text).toBe('v2 on phone');
    expect(serverDrafts.conflicts()).toEqual([{ userId: A, draftId: d.draftId, text: 'v2 on tablet', title: null }]);
    expect((await drafts.listDrafts(A)).map((x) => x.text)).toEqual(['v2 on phone']);
    expect(await rejections.list(A)).toEqual([]);
  });

  it('server mới hơn, máy không sửa: pull thay bản trên máy, không bản sao', async () => {
    const { serverDrafts, drafts, rejections, sync, tick } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'v1');
    await sync();
    tick();
    serverDrafts.editElsewhere(A, d.draftId, 'v2 on tablet');
    await sync();
    expect((await drafts.listDrafts(A)).map((x) => x.text)).toEqual(['v2 on tablet']);
    expect(await rejections.list(A)).toEqual([]);
  });

  it('pull đổi nội dung mà server chưa có (bản ghi chờ gửi đã mất): giữ bản trên máy thành nháp riêng và báo', async () => {
    const { serverDrafts, drafts, db, rejections, sync, tick } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'v1');
    await sync();
    const [local] = await drafts.listDrafts(A);
    await drafts.saveDraft(local!, 'v1 sửa trên máy');
    await db.write(async () => {
      const rows = await db.get<Outbox>('outbox').query(Q.where('entity_id', d.draftId)).fetch();
      await db.batch(...rows.map((r) => r.prepareDestroyPermanently()));
    });
    tick();
    serverDrafts.editElsewhere(A, d.draftId, 'v2 on tablet');
    await sync();
    const list = await drafts.listDrafts(A);
    expect(list.map((x) => x.text).sort()).toEqual(['v1 sửa trên máy', 'v2 on tablet']);
    const copy = list.find((x) => x.text === 'v1 sửa trên máy')!;
    expect(copy.draftId).not.toBe(d.draftId);
    expect(await rejections.list(A)).toEqual([{ recordId: copy.draftId, kind: 'writing_draft', code: DRAFT_COPY_KEPT }]);
    // Bản sao được gửi lên ở lượt sau.
    await sync();
    expect(serverDrafts.list(A).map((x) => x.text).sort()).toEqual(['v1 sửa trên máy', 'v2 on tablet']);
  });

  it('xóa trên máy: server xóa đúng nháp; xóa trên server: máy bỏ nháp đã xác nhận', async () => {
    const { serverDrafts, drafts, sync, outboxRows } = await setup();
    const a = await drafts.saveDraft(drafts.newDraft(A, null, null), 'keep');
    const b = await drafts.saveDraft(drafts.newDraft(A, null, null), 'drop on phone');
    const c = await drafts.saveDraft(drafts.newDraft(A, null, null), 'drop on tablet');
    await sync();
    await drafts.discardDraft(A, b.draftId);
    serverDrafts.remove(A, c.draftId);
    await sync();
    expect(serverDrafts.list(A).map((x) => x.id)).toEqual([a.draftId]);
    expect((await drafts.listDrafts(A)).map((x) => x.draftId)).toEqual([a.draftId]);
    expect(await outboxRows(A)).toEqual([]);
  });

  it('bỏ nháp lúc offline (GAP-141): lệnh xóa chờ trong outbox, lượt kéo về không đưa nháp lại; có mạng thì server xóa theo', async () => {
    const { serverDrafts, drafts, sync, pullOnly, tick, outboxRows } = await setup();
    const keep = await drafts.saveDraft(drafts.newDraft(A, null, null), 'keep');
    const gone = await drafts.saveDraft(drafts.newDraft(A, null, null), 'written then dropped');
    await sync();
    expect(serverDrafts.list(A).map((x) => x.id).sort()).toEqual([keep.draftId, gone.draftId].sort());

    // Offline: chỉ ghi trên máy.
    tick();
    expect(await drafts.discardDraft(A, gone.draftId)).toBe(true);
    expect(await outboxRows(A)).toEqual([{ id: gone.draftId, op: 'delete', status: 'pending' }]);
    // Server vẫn còn nháp; lượt kéo về chạy trước lượt gửi không đưa nháp đã bỏ trở lại.
    await pullOnly();
    expect((await drafts.listDrafts(A)).map((x) => x.draftId)).toEqual([keep.draftId]);

    // Có mạng: gửi lệnh xóa rồi kéo về, nháp không quay lại.
    tick();
    await sync();
    expect(serverDrafts.list(A).map((x) => x.id)).toEqual([keep.draftId]);
    expect((await drafts.listDrafts(A)).map((x) => x.draftId)).toEqual([keep.draftId]);
    expect(await outboxRows(A)).toEqual([]);
    await sync();
    expect((await drafts.listDrafts(A)).map((x) => x.draftId)).toEqual([keep.draftId]);
  });

  it('bỏ nhiều nháp lúc offline: mỗi nháp một lệnh xóa trong outbox; đồng bộ một lượt thì server xóa đủ, nháp không quay lại', async () => {
    const { serverDrafts, drafts, sync, pullOnly, tick, outboxRows } = await setup();
    const keep = await drafts.saveDraft(drafts.newDraft(A, null, null), 'keep');
    const gone = [];
    for (const text of ['one', 'two', 'three']) gone.push(await drafts.saveDraft(drafts.newDraft(A, null, null), text));
    await sync();
    expect(serverDrafts.list(A)).toHaveLength(4);

    tick();
    for (const d of gone) expect(await drafts.discardDraft(A, d.draftId)).toBe(true);
    const rows = await outboxRows(A);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.op === 'delete' && r.status === 'pending')).toBe(true);
    expect(rows.map((r) => r.id).sort()).toEqual(gone.map((d) => d.draftId).sort());
    await pullOnly();
    expect((await drafts.listDrafts(A)).map((x) => x.draftId)).toEqual([keep.draftId]);

    tick();
    await sync();
    expect(serverDrafts.list(A).map((x) => x.id)).toEqual([keep.draftId]);
    expect((await drafts.listDrafts(A)).map((x) => x.draftId)).toEqual([keep.draftId]);
    expect(await outboxRows(A)).toEqual([]);
  });

  it('"Xóa tất cả nháp" lúc offline với hơn 50 nháp: mỗi nháp một lệnh xóa, gửi thành nhiều lô; server xóa đủ, không nháp nào quay lại', async () => {
    const { serverDrafts, drafts, sync, pullOnly, tick, outboxRows } = await setup();
    // 20 nháp đã lên server (writing.max_drafts), 35 nháp viết lúc offline chưa từng gửi.
    for (let i = 0; i < 20; i++) await drafts.saveDraft(drafts.newDraft(A, null, null), `synced ${i}`);
    await sync();
    expect(serverDrafts.list(A)).toHaveLength(20);
    tick();
    for (let i = 0; i < 35; i++) await drafts.saveDraft(drafts.newDraft(A, null, null), `offline ${i}`);

    const all = await drafts.listDrafts(A);
    expect(all).toHaveLength(55);
    expect(await drafts.discardDrafts(A, all.map((d) => d.draftId))).toBe(55);
    const rows = await outboxRows(A);
    expect(rows).toHaveLength(55);
    expect(rows.every((r) => r.op === 'delete' && r.status === 'pending')).toBe(true);
    await pullOnly();
    expect(await drafts.listDrafts(A)).toEqual([]);

    tick();
    const pushed = await sync();
    expect(pushed.batches).toBeGreaterThanOrEqual(2);
    expect(pushed.done).toBe(55);
    expect(serverDrafts.list(A)).toEqual([]);
    expect(await drafts.listDrafts(A)).toEqual([]);
    expect(await outboxRows(A)).toEqual([]);
  });

  it('nháp cũ chỉ có trên máy (trước khi có đồng bộ): pull không xóa, đưa vào outbox rồi gửi lên', async () => {
    const { serverDrafts, db, drafts, sync } = await setup();
    await db.write(async () => {
      await db.get('writing_draft').create((r) => {
        const raw = (r as unknown as { _raw: Record<string, unknown> })._raw;
        Object.assign(raw, { id: 'legacy-1', user_id: A, content: 'old local draft', word_count: 3, status: 'draft', created_at: 1, updated_at: 1 });
      });
    });
    await sync();
    expect((await drafts.listDrafts(A)).map((x) => x.text)).toEqual(['old local draft']);
    await sync();
    expect(serverDrafts.list(A).map((x) => [x.id, x.text])).toEqual([['legacy-1', 'old local draft']]);
  });

  it('đổi tài khoản: chỉ gửi và kéo nháp của người đang đăng nhập; người trước đăng nhập lại thì gửi bản của mình', async () => {
    const { serverDrafts, drafts, sync, signIn, outboxRows } = await setup();
    const a = await drafts.saveDraft(drafts.newDraft(A, null, null), 'of A');
    await signIn(B);
    const b = await drafts.saveDraft(drafts.newDraft(B, null, null), 'of B');
    await sync(B);
    expect(serverDrafts.list(B).map((x) => x.id)).toEqual([b.draftId]);
    expect(serverDrafts.list(A)).toEqual([]);
    expect(await outboxRows(A)).toEqual([{ id: a.draftId, op: 'update', status: 'pending' }]);
    expect((await drafts.listDrafts(A)).map((x) => x.text)).toEqual(['of A']);
    await signIn(A);
    await sync(A);
    expect(serverDrafts.list(A).map((x) => x.id)).toEqual([a.draftId]);
    expect((await drafts.listDrafts(B)).map((x) => x.text)).toEqual(['of B']);
  });

  it('đổi tài khoản giữa hai trang pull: dừng, nháp của B không nằm dưới tên A, lượt sau của B đồng bộ được', async () => {
    const { drafts, sync, signIn, pulls } = await setup();
    await signIn(B);
    await drafts.saveDraft(drafts.newDraft(B, null, null), 'secret of B');
    await drafts.saveDraft(drafts.newDraft(B, null, null), 'second of B');
    await sync(B);
    await signIn(A);
    await drafts.saveDraft(drafts.newDraft(A, null, null), 'of A');
    pulls.limit = 1;
    pulls.before = async (call) => {
      if (call === pulls.calls && call === 3) await signIn(B);
    };
    pulls.calls = 0;
    await expect(sync(A)).rejects.toBeInstanceOf(SyncUserChangedError);
    expect((await drafts.listDrafts(A)).map((x) => x.text)).toEqual(['of A']);
    pulls.before = null;
    pulls.limit = undefined;
    await sync(B);
    await sync(B);
    expect((await drafts.listDrafts(B)).map((x) => x.text).sort()).toEqual(['second of B', 'secret of B']);
  });

  it('đợt kéo toàn bộ bị ngắt giữa chừng: lượt sau kéo tiếp vẫn bỏ nháp đã xóa trên server, nháp còn lại giữ nguyên', async () => {
    const { serverDrafts, drafts, sync, pulls, setLevel } = await setup();
    const keep = await drafts.saveDraft(drafts.newDraft(A, null, null), 'keep me');
    const gone = await drafts.saveDraft(drafts.newDraft(A, null, null), 'deleted elsewhere');
    await sync();
    serverDrafts.remove(A, gone.draftId);
    setLevel('A2');
    pulls.limit = 1;
    pulls.calls = 0;
    pulls.before = async (call) => {
      if (call === 2) throw new Error('network');
    };
    await expect(sync()).rejects.toThrow('network');
    expect((await drafts.listDrafts(A)).map((x) => x.draftId).sort()).toEqual([keep.draftId, gone.draftId].sort());
    pulls.before = null;
    pulls.limit = undefined;
    await sync();
    expect((await drafts.listDrafts(A)).map((x) => [x.draftId, x.text])).toEqual([[keep.draftId, 'keep me']]);
  });

  it('server từ chối (quá số nháp): nháp còn trên máy, dòng outbox bị từ chối, báo người học', async () => {
    const { serverDrafts, drafts, rejections, sync, outboxRows } = await setup();
    for (let i = 0; i < 20; i++) await drafts.saveDraft(drafts.newDraft(A, null, null), `d${i}`);
    await sync();
    const extra = await drafts.saveDraft(drafts.newDraft(A, null, null), 'one too many');
    await sync();
    expect(serverDrafts.list(A)).toHaveLength(20);
    expect((await drafts.getDraft(A, extra.draftId))?.text).toBe('one too many');
    expect(await outboxRows(A)).toEqual([{ id: extra.draftId, op: 'update', status: 'rejected' }]);
    expect((await rejections.list(A)).map((r) => r.code)).toEqual(['DRAFT_LIMIT_REACHED']);
  });
});

describe('lệnh xóa nháp kèm baseUpdatedAt (API-90, backend #69)', () => {
  const deletePayloads = async (db: Awaited<ReturnType<typeof setup>>['db'], u: string) =>
    (await db.get<Outbox>('outbox').query(Q.where('user_id', u), Q.where('entity_table', 'writing_draft'), Q.where('operation', 'delete')).fetch()).map(
      (o) => o.payload as Record<string, unknown>,
    );

  it('bản server mới hơn: gửi base là bản máy đã thấy; server vẫn xóa, giữ bản server ở sync_conflict; máy bỏ dòng outbox, không báo; kéo về không đưa nháp lại', async () => {
    const { serverDrafts, drafts, db, rejections, sync, tick, outboxRows } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'v1 on phone');
    await sync();
    const seen = (await readDraftAcks(db, A))[d.draftId]!.updatedAt;
    tick();
    serverDrafts.editElsewhere(A, d.draftId, 'v2 on tablet');
    tick();
    await drafts.discardDraft(A, d.draftId);
    expect(await deletePayloads(db, A)).toEqual([{ draftId: d.draftId, baseUpdatedAt: seen }]);

    await sync();
    expect(serverDrafts.list(A)).toEqual([]);
    expect(serverDrafts.conflicts()).toEqual([{ userId: A, draftId: d.draftId, text: 'v2 on tablet', title: null }]);
    expect(await outboxRows(A)).toEqual([]);
    expect(await rejections.list(A)).toEqual([]);
    expect((await readDraftAcks(db, A))[d.draftId]).toBeUndefined();
    // Hành vi thực tế: bản server mới hơn chỉ còn ở sync_conflict, lượt kéo về sau không đưa nó về máy thành nháp
    expect(await drafts.listDrafts(A)).toEqual([]);
    await sync();
    expect(await drafts.listDrafts(A)).toEqual([]);
  });

  it('bản server bằng bản máy đã thấy: xóa, không conflict', async () => {
    const { serverDrafts, drafts, db, sync, tick, outboxRows } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'v1');
    await sync();
    tick();
    await drafts.discardDraft(A, d.draftId);
    expect(await deletePayloads(db, A)).toEqual([{ draftId: d.draftId, baseUpdatedAt: serverDrafts.list(A)[0]!.updatedAt }]);
    await sync();
    expect(serverDrafts.list(A)).toEqual([]);
    expect(serverDrafts.conflicts()).toEqual([]);
    expect(await outboxRows(A)).toEqual([]);
  });

  it('nháp chưa từng đồng bộ: lệnh xóa không có baseUpdatedAt; server không có nháp → duplicate, máy bỏ dòng, không báo', async () => {
    const { serverDrafts, drafts, db, rejections, sync, outboxRows } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'never synced');
    await drafts.discardDraft(A, d.draftId);
    const [payload] = await deletePayloads(db, A);
    expect(payload).toEqual({ draftId: d.draftId });
    expect(payload).not.toHaveProperty('baseUpdatedAt');
    const pushed = await sync();
    expect(pushed).toMatchObject({ done: 1, drop: 0 });
    expect(serverDrafts.list(A)).toEqual([]);
    expect(await outboxRows(A)).toEqual([]);
    expect(await rejections.list(A)).toEqual([]);
  });

  it('xóa nhiều nháp lúc offline, một nháp vừa được sửa ở máy khác: mỗi lệnh có base riêng; server xóa đủ, chỉ nháp đó vào sync_conflict; không nháp nào quay lại', async () => {
    const { serverDrafts, drafts, db, rejections, sync, pullOnly, tick, outboxRows } = await setup();
    const keep = await drafts.saveDraft(drafts.newDraft(A, null, null), 'keep');
    const gone = [];
    for (const text of ['one', 'two', 'three']) gone.push(await drafts.saveDraft(drafts.newDraft(A, null, null), text));
    await sync();
    const acks = await readDraftAcks(db, A);
    tick();
    serverDrafts.editElsewhere(A, gone[1]!.draftId, 'two on tablet');

    tick();
    expect(await drafts.discardDrafts(A, gone.map((d) => d.draftId))).toBe(3);
    const payloads = await deletePayloads(db, A);
    expect(payloads.sort((a, b) => String(a.draftId).localeCompare(String(b.draftId)))).toEqual(
      gone.map((d) => ({ draftId: d.draftId, baseUpdatedAt: acks[d.draftId]!.updatedAt })).sort((a, b) => a.draftId.localeCompare(b.draftId)),
    );
    await pullOnly();
    expect((await drafts.listDrafts(A)).map((x) => x.draftId)).toEqual([keep.draftId]);

    await sync();
    expect(serverDrafts.list(A).map((x) => x.id)).toEqual([keep.draftId]);
    expect(serverDrafts.conflicts()).toEqual([{ userId: A, draftId: gone[1]!.draftId, text: 'two on tablet', title: null }]);
    expect(await outboxRows(A)).toEqual([]);
    expect(await rejections.list(A)).toEqual([]);
    await sync();
    expect((await drafts.listDrafts(A)).map((x) => x.draftId)).toEqual([keep.draftId]);
  });
});
