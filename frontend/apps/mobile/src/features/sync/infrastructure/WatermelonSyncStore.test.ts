import { beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '@nozbe/watermelondb';
import { createTestDatabase } from '../../../test/createTestDatabase';
import { APPLIED_TABLES, type ApplyPageInput } from '../application/syncPull';
import { SYNC_TABLES, type SyncChanges, type SyncPullPage } from '../application/syncPullTypes';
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

  it('wipe nhiều trang: nháp ở trang sau giữ trạng thái trên máy và submissionId; nháp không thấy cả đợt bị xóa ở trang cuối', async () => {
    const d = (id: string, text: string) => ({ id, promptSource: 'freeform' as const, text, wordCount: 1, createdAt: T, updatedAt: T });
    await store().applyPage(input({ writingDraft: { created: [], updated: [d('d1', 'x'), d('d2', 'y')], deleted: [] } }));
    await db.write(async () => {
      const r = await db.get('writing_draft').find('d1');
      await r.update((x) => Object.assign((x as unknown as { _raw: Record<string, unknown> })._raw, { status: 'quota_held', submission_id: 's1' }));
    });
    const sweep = { seenDrafts: new Set<string>(), final: false };
    // Trang đầu của đợt wipe: chưa có nháp nào, không xóa nháp.
    await store().applyPage(input({}, { wipe: true, sweep }));
    expect((await raw('writing_draft')).map((r) => r.id).sort()).toEqual(['d1', 'd2']);
    sweep.final = true;
    await store().applyPage(input({ writingDraft: { created: [], updated: [d('d1', 'x2')], deleted: [] } }, { sweep }));
    expect((await raw('writing_draft')).map((r) => [r.id, r.content, r.status, r.submission_id])).toEqual([['d1', 'x2', 'quota_held', 's1']]);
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
