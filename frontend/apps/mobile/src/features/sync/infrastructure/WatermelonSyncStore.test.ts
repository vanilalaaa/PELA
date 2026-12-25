import { beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '@nozbe/watermelondb';
import { createTestDatabase } from '../../../test/createTestDatabase';
import { draftHash } from '../application/draftSync';
import { APPLIED_TABLES, pullChanges, type ApplyPageInput } from '../application/syncPull';
import { SYNC_TABLES, type SyncChanges, type SyncPullPage } from '../application/syncPullTypes';
import { updateDraftAcks } from './WatermelonDraftAcks';
import { draftSweepKey } from './WatermelonDraftSweep';
import { SYNC_PULL_STATE_KEY, createWatermelonSyncStore } from './WatermelonSyncStore';

const ME = 'u-1';
const T = '2026-12-24T03:00:00.000Z';
const empty = (): SyncChanges => Object.fromEntries(SYNC_TABLES.map((t) => [t, { created: [], updated: [], deleted: [] }])) as unknown as SyncChanges;
const topic = (id: string, name = id) => ({ id, cefrLevel: 'A1' as const, name, orderIndex: 1, createdAt: T, updatedAt: T });

function input(changes: Partial<SyncChanges>, over: Partial<ApplyPageInput> = {}): ApplyPageInput {
  const page: SyncPullPage = { cursor: 'c1', hasMore: false, reset: false, config: null, changes: { ...empty(), ...changes } };
  return { userId: ME, page, wipe: false, tables: APPLIED_TABLES, protectedIds: {}, next: { userId: ME, cursor: page.cursor, config: null }, ...over };
}

describe('WatermelonSyncStore', () => {
  let db: Database;
  const raw = async (table: string) => (await db.get(table).query().fetch()).map((r) => (r as unknown as { _raw: Record<string, unknown> })._raw);
  const store = () => createWatermelonSyncStore(async () => db);

  beforeEach(() => {
    db = createTestDatabase();
  });

  it('tạo mới bản ghi trong updated, đổi ngày giờ sang epoch ms, lưu trạng thái sau khi ghi', async () => {
    await store().applyPage(input({ topic: { created: [], updated: [topic('t1')], deleted: [] } }));
    const [row] = await raw('topic');
    expect(row).toMatchObject({ id: 't1', name: 't1', cefr_level: 'A1', status: 'published', created_at: Date.parse(T) });
    expect(await store().readState()).toEqual({ userId: ME, cursor: 'c1', config: null });
  });

  it('cập nhật bản ghi đã có, áp lại cùng trang không đổi kết quả', async () => {
    const s = store();
    await s.applyPage(input({ topic: { created: [], updated: [topic('t1')], deleted: [] } }));
    const next = input({ topic: { created: [], updated: [topic('t1', 'Du lịch')], deleted: [] } });
    await s.applyPage(next);
    await s.applyPage(next);
    expect((await raw('topic')).map((r) => [r.id, r.name])).toEqual([['t1', 'Du lịch']]);
  });

  it('xóa bản ghi trong deleted; id không có trên máy thì bỏ qua', async () => {
    const s = store();
    await s.applyPage(input({ topic: { created: [], updated: [topic('t1'), topic('t2')], deleted: [] } }));
    await s.applyPage(input({ topic: { created: [], updated: [], deleted: ['t1', 'khong-co'] } }));
    expect((await raw('topic')).map((r) => r.id)).toEqual(['t2']);
  });

  it('wipe: xóa dòng không có trong trang, giữ dòng vừa nhận và dòng được bảo vệ', async () => {
    const s = store();
    const progress = (id: string) => ({ id, lessonId: id, status: 'completed' as const, starsEarned: 3, correctCount: 8, totalCount: 10, resumeState: null, completedAt: T });
    await s.applyPage(input({ topic: { created: [], updated: [topic('t1'), topic('t2')], deleted: [] }, lessonProgress: { created: [], updated: [progress('p1'), progress('p2')], deleted: [] } }));
    await s.applyPage(input({ topic: { created: [], updated: [topic('t2', 'mới')], deleted: [] } }, { wipe: true, protectedIds: { lessonProgress: new Set(['p1']) } }));
    expect((await raw('topic')).map((r) => [r.id, r.name])).toEqual([['t2', 'mới']]);
    expect((await raw('lesson_progress')).map((r) => r.id)).toEqual(['p1']);
  });

  it('dòng được bảo vệ (còn chờ trong outbox) không bị ghi đè hay xóa', async () => {
    const s = store();
    const progress = (stars: number) => ({ id: 'p1', lessonId: 'l1', status: 'completed' as const, starsEarned: stars, resumeState: { step: 2 }, completedAt: null });
    await s.applyPage(input({ lessonProgress: { created: [], updated: [progress(2)], deleted: [] } }));
    const keep = { lessonProgress: new Set(['p1']) };
    await s.applyPage(input({ lessonProgress: { created: [], updated: [progress(5)], deleted: [] } }, { protectedIds: keep }));
    await s.applyPage(input({ lessonProgress: { created: [], updated: [], deleted: ['p1'] } }, { protectedIds: keep }));
    expect(await raw('lesson_progress')).toEqual([expect.objectContaining({ id: 'p1', stars_earned: 2, user_id: ME, resume_state: '{"step":2}' })]);
  });

  it('không đụng outbox của tính năng khác; nháp Writing của server được áp', async () => {
    await db.write(async () => {
      await db.get('outbox').create((o) => Object.assign((o as unknown as { _raw: Record<string, unknown> })._raw, { user_id: ME, entity_table: 'lesson_session', entity_id: 'x', operation: 'create', payload: '{}', status: 'pending', retry_count: 0, created_at: 1 }));
    });
    const draft = { id: 'd1', promptSource: 'freeform' as const, text: 'x', wordCount: 1, createdAt: T, updatedAt: T };
    await store().applyPage(input({ writingDraft: { created: [], updated: [draft], deleted: [] } }, { wipe: true }));
    expect(await raw('outbox')).toHaveLength(1);
    expect((await raw('writing_draft')).map((r) => [r.id, r.content, r.user_id])).toEqual([['d1', 'x', ME]]);
  });

  it('lỗi giữa batch: không ghi gì, trạng thái không đổi', async () => {
    const s = store();
    await s.applyPage(input({ topic: { created: [], updated: [topic('t1')], deleted: [] } }));
    const bad = input({ topic: { created: [], updated: [topic('t9')], deleted: [] }, lesson: { created: [], updated: [{ id: 'l1' } as never], deleted: [] } }, { next: { userId: ME, cursor: 'c2', config: null } });
    bad.page.changes.lesson.updated[0] = null as never;
    await expect(s.applyPage(bad)).rejects.toThrow();
    expect((await raw('topic')).map((r) => r.id)).toEqual(['t1']);
    expect((await s.readState())?.cursor).toBe('c1');
  });

  it('trạng thái hỏng trong localStorage: coi như chưa kéo', async () => {
    await db.localStorage.set(SYNC_PULL_STATE_KEY, { userId: 1 });
    expect(await store().readState()).toBeNull();
  });
});

describe('WatermelonSyncStore: nháp Writing trong đợt kéo toàn bộ (reset)', () => {
  const T2 = '2026-12-25T03:00:00.000Z';
  let db: Database;
  const store = () => createWatermelonSyncStore(async () => db);
  const draft = (id: string, text: string, updatedAt = T) => ({ id, promptSource: 'freeform' as const, text, wordCount: 1, createdAt: T, updatedAt });
  const pageOf = (cursor: string, drafts: ReturnType<typeof draft>[], over: Partial<SyncPullPage> = {}): SyncPullPage => ({
    cursor,
    hasMore: false,
    reset: false,
    config: null,
    changes: { ...empty(), writingDraft: { created: [], updated: drafts, deleted: [] } },
    ...over,
  });
  /** Nguồn pull theo kịch bản: 'fail' = mất mạng ở lần gọi đó. */
  const scripted = (steps: (SyncPullPage | 'fail')[]) => ({
    pull: async () => {
      const step = steps.shift();
      if (!step || step === 'fail') throw new Error('network');
      return step;
    },
  });
  const drafts = async () =>
    (await db.get('writing_draft').query().fetch())
      .map((r) => (r as unknown as { _raw: Record<string, unknown> })._raw)
      .map((r) => [r.id, r.content, r.status, r.submission_id])
      .sort();
  const setRaw = (id: string, values: Record<string, unknown>) =>
    db.write(async () => {
      const r = await db.get('writing_draft').find(id);
      await r.update((x) => Object.assign((x as unknown as { _raw: Record<string, unknown> })._raw, values));
    });

  beforeEach(async () => {
    db = createTestDatabase();
    // Máy đã có d1, d2 (server đã xác nhận) và cursor của lần kéo trước; d1 đang giữ vì hết lượt chấm.
    await store().applyPage(input({ writingDraft: { created: [], updated: [draft('d1', 'x'), draft('d2', 'y')], deleted: [] } }));
    await setRaw('d1', { status: 'quota_held', submission_id: 's1' });
  });

  it('nhiều trang trong một lần: nháp ở trang sau giữ trạng thái và submissionId; nháp không thấy cả đợt bị xóa ở trang cuối', async () => {
    const source = scripted([pageOf('r1', [], { reset: true, hasMore: true }), pageOf('r2', [draft('d1', 'x2')])]);
    await pullChanges({ source, store: store() }, ME);
    expect(await drafts()).toEqual([['d1', 'x2', 'quota_held', 's1']]);
    expect(await db.localStorage.get(draftSweepKey(ME))).toBeUndefined();
  });

  it('đợt bị ngắt (mất mạng) rồi kéo tiếp ở lượt sau: vẫn quét ở trang cuối, nháp đã thấy trước khi ngắt được giữ', async () => {
    // Server đã xóa d2 ở máy khác rồi cursor hết hạn: đợt kéo toàn bộ, trang 1 có d1, trang 2 mất mạng.
    const source = scripted([pageOf('r1', [draft('d1', 'x')], { reset: true, hasMore: true }), 'fail', pageOf('r2', [])]);
    await expect(pullChanges({ source, store: store() }, ME)).rejects.toThrow('network');
    expect((await drafts()).map((d) => d[0])).toEqual(['d1', 'd2']);
    await pullChanges({ source, store: store() }, ME);
    expect(await drafts()).toEqual([['d1', 'x', 'quota_held', 's1']]);
    expect(await db.localStorage.get(draftSweepKey(ME))).toBeUndefined();
  });

  it('đợt dừng vì chạm số trang tối đa: lượt sau kéo tiếp và quét ở trang cuối', async () => {
    const source = scripted([pageOf('r1', [], { reset: true, hasMore: true }), pageOf('r2', [draft('d1', 'x')])]);
    await expect(pullChanges({ source, store: store() }, ME, 1)).resolves.toMatchObject({ pages: 1, hasMore: true });
    expect((await drafts()).map((d) => d[0])).toEqual(['d1', 'd2']);
    await pullChanges({ source, store: store() }, ME);
    expect((await drafts()).map((d) => d[0])).toEqual(['d1']);
  });

  it('nháp được gửi lên server sau khi đợt bắt đầu (server đã đi qua vị trí id của nó) không bị quét nhầm', async () => {
    const source = scripted([pageOf('r1', [], { reset: true, hasMore: true }), 'fail', pageOf('r2', [])]);
    await expect(pullChanges({ source, store: store() }, ME)).rejects.toThrow('network');
    // Giữa hai lượt: d1 sửa trên máy và gửi lên được; d3 tạo trên máy và gửi lên được. Trang còn lại không có cả hai.
    await setRaw('d1', { content: 'x3' });
    await db.write(async () => {
      await db.get('writing_draft').create((r) =>
        Object.assign((r as unknown as { _raw: Record<string, unknown> })._raw, { id: 'd3', user_id: ME, content: 'z', word_count: 1, status: 'quota_held', submission_id: 's3', created_at: 1, updated_at: 1 }),
      );
    });
    await updateDraftAcks(db, ME, { d1: { updatedAt: T2, hash: draftHash(null, 'x3') }, d3: { updatedAt: T2, hash: draftHash(null, 'z') } });
    await pullChanges({ source, store: store() }, ME);
    // d2 có từ đầu đợt, bản xác nhận không đổi, không thấy ở trang nào: đã xóa trên server.
    expect(await drafts()).toEqual([
      ['d1', 'x3', 'quota_held', 's1'],
      ['d3', 'z', 'quota_held', 's3'],
    ]);
  });

  it('server mở đợt mới khi đợt cũ còn dở: không dùng lại id đã thấy của đợt cũ', async () => {
    // Đợt cũ thấy d1 rồi bị ngắt; cursor hết hạn nên server kéo lại từ đầu, đợt mới chỉ có d2 (d1 đã xóa trên server).
    const source = scripted([pageOf('r1', [draft('d1', 'x')], { reset: true, hasMore: true }), 'fail', pageOf('s1', [draft('d2', 'y')], { reset: true })]);
    await expect(pullChanges({ source, store: store() }, ME)).rejects.toThrow('network');
    await pullChanges({ source, store: store() }, ME);
    expect((await drafts()).map((d) => d[0])).toEqual(['d2']);
  });

  it('trạng thái đợt hỏng trên máy: không quét, không lỗi', async () => {
    await db.localStorage.set(draftSweepKey(ME), { start: 5, seen: 'x' });
    await store().applyPage(input({}));
    expect((await drafts()).map((d) => d[0])).toEqual(['d1', 'd2']);
  });

  it('kéo bình thường (không reset) không quét: nháp không có trong trang được giữ', async () => {
    await pullChanges({ source: scripted([pageOf('c2', [])]), store: store() }, ME);
    expect((await drafts()).map((d) => d[0])).toEqual(['d1', 'd2']);
  });
});
