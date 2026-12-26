import { describe, expect, it } from 'vitest';
import { createTestDatabase } from '../../../test/createTestDatabase';
import type { WritingDraft } from '../application';
import { Q } from '@nozbe/watermelondb';
import type { Outbox } from '../../../core/infrastructure/database/models';
import { updateDraftAcks } from '../../sync/infrastructure/WatermelonDraftAcks';
import { createWatermelonWritingDraftStore } from './WatermelonWritingDraftStore';

const draft = (over: Partial<WritingDraft> = {}): WritingDraft => ({
  draftId: '00000000-0000-4000-8000-000000000001',
  userId: 'u1',
  submissionId: '00000000-0000-4000-8000-0000000000aa',
  prompt: {
    promptSource: 'ai_generated',
    promptText: 'Write an email to a friend about your holiday.',
    cacheHit: true,
    ragCacheId: '00000000-0000-4000-8000-0000000000cc',
    minWords: 40,
    maxWords: 100,
    taskType: 'email',
  },
  topic: 'Travel',
  title: null,
  text: 'Hello there',
  wordCount: 2,
  status: 'editing',
  createdAt: '2026-12-10T01:00:00.000Z',
  updatedAt: '2026-12-10T01:00:00.000Z',
  ...over,
});

describe('WatermelonWritingDraftStore (LokiJS)', () => {
  it('lưu rồi đọc lại đủ trường, kể cả đề AI và submissionId', async () => {
    const db = createTestDatabase();
    const store = createWatermelonWritingDraftStore(async () => db);
    await store.save(draft(), 'upsert');
    expect(await store.get('u1', draft().draftId)).toEqual(draft());
  });

  it('save lần hai cập nhật bản ghi cũ, không tạo bản mới', async () => {
    const db = createTestDatabase();
    const store = createWatermelonWritingDraftStore(async () => db);
    await store.save(draft(), 'upsert');
    await store.save(draft({ text: 'Hello there friend', wordCount: 3, status: 'quotaHeld', updatedAt: '2026-12-10T02:00:00.000Z' }), 'upsert');
    const all = await store.list('u1');
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ text: 'Hello there friend', status: 'quotaHeld', submissionId: draft().submissionId });
  });

  it('viết tự do lưu prompt null; list theo userId, mới sửa nhất trước; remove xóa đúng nháp', async () => {
    const db = createTestDatabase();
    const store = createWatermelonWritingDraftStore(async () => db);
    const a = draft({ draftId: '00000000-0000-4000-8000-000000000002', prompt: null, topic: null });
    const b = draft({ draftId: '00000000-0000-4000-8000-000000000003', updatedAt: '2026-12-10T03:00:00.000Z' });
    await store.save(a, 'upsert');
    await store.save(b, 'upsert');
    await store.save(draft({ draftId: '00000000-0000-4000-8000-000000000004', userId: 'u2' }), 'upsert');
    expect((await store.list('u1')).map((d) => d.draftId)).toEqual([b.draftId, a.draftId]);
    expect((await store.get('u1', a.draftId))?.prompt).toBeNull();
    expect(await store.get('u2', a.draftId)).toBeNull();
    await store.remove('u1', a.draftId);
    expect((await store.list('u1')).map((d) => d.draftId)).toEqual([b.draftId]);
  });

  it('bản chụp đã nộp (GAP-10): ẩn khỏi list, tìm được theo submissionId', async () => {
    const db = createTestDatabase();
    const store = createWatermelonWritingDraftStore(async () => db);
    const snap = draft({ status: 'submitted' });
    await store.save(snap, 'upsert');
    expect(await store.list('u1')).toEqual([]);
    expect(await store.findBySubmission('u1', snap.submissionId)).toEqual(snap);
    expect(await store.findBySubmission('u2', snap.submissionId)).toBeNull();
  });

  it('tiêu đề bài tự do (v3, API-56) lưu và đọc lại', async () => {
    const db = createTestDatabase();
    const store = createWatermelonWritingDraftStore(async () => db);
    const d = draft({ prompt: null, title: 'My weekend' });
    await store.save(d, 'upsert');
    expect((await store.get('u1', d.draftId))?.title).toBe('My weekend');
  });

  describe('outbox đi kèm (UC-14)', () => {
    const outboxOf = async (db: ReturnType<typeof createTestDatabase>, userId: string) =>
      (await db.get<Outbox>('outbox').query(Q.where('user_id', userId), Q.where('entity_table', 'writing_draft')).fetch()).map((o) => ({
        id: o.entityId,
        op: o.operation,
        status: o.status,
        payload: o.payload,
      })).sort((a, b) => a.id.localeCompare(b.id));

    it('lưu: một dòng chờ gửi cho mỗi nháp, nội dung mới nhất, base là bản server đã xác nhận', async () => {
      const db = createTestDatabase();
      const store = createWatermelonWritingDraftStore(async () => db);
      await store.save(draft(), 'upsert');
      await updateDraftAcks(db, 'u1', { [draft().draftId]: { updatedAt: '2026-12-10T01:30:00.000Z', hash: 1 } });
      await store.save(draft({ text: 'Hello again' }), 'upsert');
      expect(await outboxOf(db, 'u1')).toEqual([
        {
          id: draft().draftId,
          op: 'update',
          status: 'pending',
          payload: {
            draftId: draft().draftId,
            promptSource: 'ai_generated',
            promptQuestionId: null,
            ragCacheId: '00000000-0000-4000-8000-0000000000cc',
            title: null,
            text: 'Hello again',
            baseUpdatedAt: '2026-12-10T01:30:00.000Z',
          },
        },
      ]);
    });

    it('bài tự do gửi tiêu đề; đề có sẵn gửi id đề', async () => {
      const db = createTestDatabase();
      const store = createWatermelonWritingDraftStore(async () => db);
      await store.save(draft({ prompt: null, title: 'My day' }), 'upsert');
      const bank = { promptSource: 'bank' as const, questionId: '9a000000-0000-4000-8000-000000000001', promptText: 'x', cacheHit: false };
      await store.save(draft({ draftId: '00000000-0000-4000-8000-000000000002', prompt: bank, title: 'ignored' }), 'upsert');
      const rows = await outboxOf(db, 'u1');
      expect(rows.map((r) => [r.payload.promptSource, r.payload.title, r.payload.promptQuestionId])).toEqual([
        ['freeform', 'My day', null],
        ['bank', null, '9a000000-0000-4000-8000-000000000001'],
      ]);
    });

    it('bỏ nháp: xóa trên máy và thay bằng bản ghi xóa của đúng người, đúng nháp; nháp người khác không đụng', async () => {
      const db = createTestDatabase();
      const store = createWatermelonWritingDraftStore(async () => db);
      await store.save(draft(), 'upsert');
      await store.save(draft({ userId: 'u2', draftId: '00000000-0000-4000-8000-000000000009' }), 'upsert');
      await store.remove('u1', draft().draftId);
      // Xóa nháp không phải của mình: không đụng nháp u2, chỉ ghi lệnh xóa của u1 (server cũng chỉ xóa nháp của đúng người).
      await store.remove('u1', '00000000-0000-4000-8000-000000000009');
      expect(await store.get('u1', draft().draftId)).toBeNull();
      expect(await store.get('u2', '00000000-0000-4000-8000-000000000009')).not.toBeNull();
      expect((await outboxOf(db, 'u1')).map((r) => [r.id, r.op, r.payload])).toEqual([
        [draft().draftId, 'delete', { draftId: draft().draftId }],
        ['00000000-0000-4000-8000-000000000009', 'delete', { draftId: '00000000-0000-4000-8000-000000000009' }],
      ]);
      expect((await outboxOf(db, 'u2')).map((r) => r.op)).toEqual(['update']);
    });

    it('nháp bị xóa ở máy khác (DRAFT_DELETED, API-91): forget bỏ nháp và lệnh lưu còn chờ, không ghi lệnh xóa; nháp khác không đụng', async () => {
      const db = createTestDatabase();
      const store = createWatermelonWritingDraftStore(async () => db);
      const other = '00000000-0000-4000-8000-000000000002';
      await store.save(draft(), 'upsert');
      await store.save(draft({ draftId: other }), 'upsert');
      await store.forget('u1', draft().draftId);
      expect(await store.get('u1', draft().draftId)).toBeNull();
      expect((await outboxOf(db, 'u1')).map((r) => [r.id, r.op])).toEqual([[other, 'update']]);
      // Gọi lại khi đã bỏ: không lỗi, không ghi gì.
      await store.forget('u1', draft().draftId);
      expect((await outboxOf(db, 'u1')).map((r) => r.id)).toEqual([other]);
    });

    it('nộp bài: giữ bản chụp trên máy và gửi lệnh xóa nháp; bỏ bản chụp không ghi outbox', async () => {
      const db = createTestDatabase();
      const store = createWatermelonWritingDraftStore(async () => db);
      await store.save(draft({ status: 'submitted' }), 'delete');
      expect((await outboxOf(db, 'u1')).map((r) => r.op)).toEqual(['delete']);
      await db.write(async () => {
        const rows = await db.get<Outbox>('outbox').query().fetch();
        await db.batch(...rows.map((r) => r.prepareDestroyPermanently()));
      });
      await store.removeSnapshot('u1', draft().draftId);
      expect(await store.get('u1', draft().draftId)).toBeNull();
      expect(await outboxOf(db, 'u1')).toEqual([]);
    });

    it('chấm hỏng (GAP-10): restoreSnapshot gọi hai lần cùng lúc chỉ tạo một nháp, bỏ bản chụp, một lệnh lưu với base null', async () => {
      const db = createTestDatabase();
      const store = createWatermelonWritingDraftStore(async () => db);
      const sub = draft({ submissionId: draft().draftId, status: 'submitted' });
      await store.save(sub, 'clear');
      let n = 0;
      const restore = (s: WritingDraft): WritingDraft => {
        const id = `00000000-0000-4000-8000-00000000010${++n}`;
        return { ...s, draftId: id, submissionId: id, status: 'editing' };
      };
      const [a, b] = await Promise.all([store.restoreSnapshot('u1', sub.submissionId, restore), store.restoreSnapshot('u1', sub.submissionId, restore)]);
      const made = [a, b].filter((x) => x !== null);
      expect(made).toHaveLength(1);
      expect(await store.list('u1')).toEqual([made[0]]);
      expect(await store.findBySubmission('u1', sub.submissionId)).toBeNull();
      expect((await outboxOf(db, 'u1')).map((r) => [r.id, r.op, r.payload.text, r.payload.baseUpdatedAt])).toEqual([
        [made[0]!.draftId, 'update', 'Hello there', null],
      ]);
      // Không còn bản chụp: không làm gì; nháp đang viết cùng id bài nộp không bị coi là bản chụp.
      expect(await store.restoreSnapshot('u1', sub.submissionId, restore)).toBeNull();
      expect(await store.restoreSnapshot('u1', made[0]!.submissionId, restore)).toBeNull();
      expect(await store.list('u1')).toHaveLength(1);
    });
  });
});
