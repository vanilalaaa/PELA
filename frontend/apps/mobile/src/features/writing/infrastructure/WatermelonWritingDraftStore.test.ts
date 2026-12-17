import { describe, expect, it } from 'vitest';
import { createTestDatabase } from '../../../test/createTestDatabase';
import type { WritingDraft } from '../application';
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
    await store.save(draft());
    expect(await store.get('u1', draft().draftId)).toEqual(draft());
  });

  it('save lần hai cập nhật bản ghi cũ, không tạo bản mới', async () => {
    const db = createTestDatabase();
    const store = createWatermelonWritingDraftStore(async () => db);
    await store.save(draft());
    await store.save(draft({ text: 'Hello there friend', wordCount: 3, status: 'quotaHeld', updatedAt: '2026-12-10T02:00:00.000Z' }));
    const all = await store.list('u1');
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ text: 'Hello there friend', status: 'quotaHeld', submissionId: draft().submissionId });
  });

  it('viết tự do lưu prompt null; list theo userId, mới sửa nhất trước; remove xóa đúng nháp', async () => {
    const db = createTestDatabase();
    const store = createWatermelonWritingDraftStore(async () => db);
    const a = draft({ draftId: '00000000-0000-4000-8000-000000000002', prompt: null, topic: null });
    const b = draft({ draftId: '00000000-0000-4000-8000-000000000003', updatedAt: '2026-12-10T03:00:00.000Z' });
    await store.save(a);
    await store.save(b);
    await store.save(draft({ draftId: '00000000-0000-4000-8000-000000000004', userId: 'u2' }));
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
    await store.save(snap);
    expect(await store.list('u1')).toEqual([]);
    expect(await store.findBySubmission('u1', snap.submissionId)).toEqual(snap);
    expect(await store.findBySubmission('u2', snap.submissionId)).toBeNull();
  });

  it('tiêu đề bài tự do (v3, API-56) lưu và đọc lại', async () => {
    const db = createTestDatabase();
    const store = createWatermelonWritingDraftStore(async () => db);
    const d = draft({ prompt: null, title: 'My weekend' });
    await store.save(d);
    expect((await store.get('u1', d.draftId))?.title).toBe('My weekend');
  });
});
