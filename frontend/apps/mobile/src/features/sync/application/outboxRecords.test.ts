import { describe, expect, it, vi } from 'vitest';
import type { OutboxFate } from '../../../core/application/outboxFate';
import type { SyncRejection, SyncRejectionStore } from './syncRejections';
import { OUTBOX_ENTITY, createSyncOutbox, toSyncRecord, type OutboxRow, type SyncFateHandlers } from './outboxRecords';

const AT = '2026-12-24T01:00:00.000Z';
const row = (entityTable: string, payload: unknown, id = 'a0000000-0000-4000-8000-000000000001'): OutboxRow => ({ id, entityTable, createdAt: AT, payload });
const lesson = { sessionId: 's1', lessonId: 'l1', startedAt: '2026-12-24T00:50:00Z', completedAt: null, answers: [{ questionId: 'q1', answer: 'a', answeredAt: AT, attemptNo: 1 }] };
const done: OutboxFate = { kind: 'done', status: 'accepted', outcome: null };

describe('toSyncRecord', () => {
  it('Lesson: lessonId vào payload; completedAt null thì lấy giờ ghi outbox (K36)', () => {
    expect(toSyncRecord(row(OUTBOX_ENTITY.lesson, lesson))).toEqual({
      id: 'a0000000-0000-4000-8000-000000000001',
      kind: 'lesson_answers',
      createdAt: AT,
      payload: { ...lesson, completedAt: AT },
    });
    expect(toSyncRecord(row(OUTBOX_ENTITY.lesson, { ...lesson, completedAt: '2026-12-24T00:59:00Z' }))?.payload).toMatchObject({ completedAt: '2026-12-24T00:59:00Z' });
  });

  it('Challenge: phiên lấy từ server, offlineSession null, completedAt = giờ ghi', () => {
    const answers = [{ itemId: 'i1', answer: 'x', answeredAt: AT }];
    expect(toSyncRecord(row(OUTBOX_ENTITY.challenge, { sessionId: 's2', answers }))).toMatchObject({
      kind: 'challenge_answers',
      payload: { sessionId: 's2', answers, completedAt: AT, offlineSession: null },
    });
  });

  it('Challenge sinh offline: offlineSession đi kèm bản ghi (UC-21 A1)', () => {
    const offlineSession = { type: 'daily', challengeDate: '2026-12-24', items: [{ itemId: 'i1', position: 1, vocabId: 'v1', type: 'spelling', direction: null, source: 'new_vocab', prompt: 'chú', options: ['U', 'N', 'C', 'L', 'E'] }] };
    expect(toSyncRecord(row(OUTBOX_ENTITY.challenge, { sessionId: 's2', answers: [], offlineSession }))?.payload).toMatchObject({ sessionId: 's2', completedAt: AT, offlineSession });
  });

  it('nháp Writing: update → writing_draft đủ trường, base null khi chưa thấy; delete → writing_draft_delete', () => {
    const draft = { draftId: 'd1', promptSource: 'freeform', promptQuestionId: null, ragCacheId: null, title: '', text: 'hello' };
    expect(toSyncRecord({ ...row(OUTBOX_ENTITY.writingDraft, draft), operation: 'update' })).toMatchObject({
      kind: 'writing_draft',
      payload: { ...draft, baseUpdatedAt: null },
    });
    expect(toSyncRecord({ ...row(OUTBOX_ENTITY.writingDraft, { draftId: 'd1' }), operation: 'delete' })).toMatchObject({ kind: 'writing_draft_delete', payload: { draftId: 'd1' } });
    expect(toSyncRecord({ ...row(OUTBOX_ENTITY.writingDraft, { draftId: 'd1' }), operation: 'update' })).toBeNull();
  });

  it('xóa nháp (API-90): có baseUpdatedAt thì gửi kèm; chưa từng đồng bộ (vắng hoặc null) thì không có khóa baseUpdatedAt', () => {
    const at = '2026-12-26T03:00:00.123Z';
    expect(toSyncRecord({ ...row(OUTBOX_ENTITY.writingDraft, { draftId: 'd1', baseUpdatedAt: at }), operation: 'delete' })?.payload).toEqual({ draftId: 'd1', baseUpdatedAt: at });
    expect(toSyncRecord({ ...row(OUTBOX_ENTITY.writingDraft, { draftId: 'd1' }), operation: 'delete' })?.payload).toEqual({ draftId: 'd1' });
    expect(toSyncRecord({ ...row(OUTBOX_ENTITY.writingDraft, { draftId: 'd1', baseUpdatedAt: null }), operation: 'delete' })?.payload).toEqual({ draftId: 'd1' });
  });

  it('Listening và báo lỗi: payload giữ nguyên', () => {
    const listening = { sessionId: 's3', clipId: 'c1', answers: [] };
    expect(toSyncRecord(row(OUTBOX_ENTITY.listening, listening))).toMatchObject({ kind: 'listening_answers', payload: listening });
    const report = { reportId: 'r1', category: 'bug', message: 'x', source: 'settings' };
    expect(toSyncRecord(row(OUTBOX_ENTITY.report, report))).toMatchObject({ kind: 'app_report', payload: report });
  });

  it.each([
    ['payload hỏng', row(OUTBOX_ENTITY.lesson, 'junk')],
    ['Lesson thiếu lessonId', row(OUTBOX_ENTITY.lesson, { sessionId: 's', answers: [] })],
    ['Challenge thiếu answers', row(OUTBOX_ENTITY.challenge, { sessionId: 's' })],
    ['báo lỗi thiếu reportId', row(OUTBOX_ENTITY.report, {})],
    ['loại lạ', row('writing_draft', { a: 1 })],
  ])('%s: null (ở lại outbox, không gửi)', (_name, r) => {
    expect(toSyncRecord(r)).toBeNull();
  });
});

function memoryRejections(fail = false) {
  const items: SyncRejection[] = [];
  const store: SyncRejectionStore = {
    add: async (_u, r) => {
      if (fail) throw new Error('disk');
      items.push(r);
    },
    list: async () => items,
    dismiss: async () => undefined,
  };
  return { store, items };
}

describe('createSyncOutbox', () => {
  const handlers = (): SyncFateHandlers => ({ lesson: vi.fn(async () => undefined), challenge: vi.fn(async () => undefined), listening: vi.fn(async () => undefined), report: vi.fn(async () => undefined), writingDraft: vi.fn(async () => undefined) });

  it('pending bỏ dòng không dựng được, giữ thứ tự', async () => {
    const outbox = createSyncOutbox(async () => [row(OUTBOX_ENTITY.report, { reportId: 'r1' }, 'id1'), row('x', {}, 'id2'), row(OUTBOX_ENTITY.lesson, lesson, 'id3')], handlers(), memoryRejections().store);
    expect((await outbox.pending('u')).map((r) => r.id)).toEqual(['id1', 'id3']);
  });

  it('settle chuyển số phận về đúng tính năng', async () => {
    const h = handlers();
    const outbox = createSyncOutbox(
      async () => [
        row(OUTBOX_ENTITY.lesson, lesson, 'id1'),
        row(OUTBOX_ENTITY.challenge, { sessionId: 's2', answers: [] }, 'id2'),
        row(OUTBOX_ENTITY.listening, { sessionId: 's3', clipId: 'c', answers: [] }, 'id3'),
        row(OUTBOX_ENTITY.report, { reportId: 'r4' }, 'id4'),
      ],
      h,
      memoryRejections().store,
    );
    for (const r of await outbox.pending('u')) await outbox.settle('u', r, done);
    expect(h.lesson).toHaveBeenCalledWith('u', expect.objectContaining({ sessionId: 's1', lessonId: 'l1' }), done);
    expect(h.challenge).toHaveBeenCalledWith('u', { sessionId: 's2', answers: [] }, done);
    expect(h.listening).toHaveBeenCalledWith('u', expect.objectContaining({ sessionId: 's3' }), done);
    expect(h.report).toHaveBeenCalledWith('u', expect.objectContaining({ reportId: 'r4' }), done);
  });

  it('bị từ chối hẳn: ghi thông báo cho người học trước, rồi tính năng mới xóa', async () => {
    const order: string[] = [];
    const h = handlers();
    h.listening = vi.fn(async () => void order.push('feature'));
    const rej = memoryRejections();
    const add = rej.store.add;
    rej.store.add = async (u, r) => (order.push('notice'), add(u, r));
    const outbox = createSyncOutbox(async () => [row(OUTBOX_ENTITY.listening, { sessionId: 's3', clipId: 'c', answers: [] }, 'id3')], h, rej.store);
    const [record] = await outbox.pending('u');
    await outbox.settle('u', record!, { kind: 'drop', code: 'VALIDATION_FAILED', details: null });
    expect(order).toEqual(['notice', 'feature']);
    expect(rej.items).toEqual([{ recordId: 'id3', kind: 'listening_answers', code: 'VALIDATION_FAILED' }]);
  });

  it('ghi thông báo lỗi: không chuyển số phận, bản ghi ở lại outbox (không xóa âm thầm)', async () => {
    const h = handlers();
    const outbox = createSyncOutbox(async () => [row(OUTBOX_ENTITY.report, { reportId: 'r4' }, 'id4')], h, memoryRejections(true).store);
    const [record] = await outbox.pending('u');
    await expect(outbox.settle('u', record!, { kind: 'drop', code: 'REPORT_ID_CONFLICT', details: null })).rejects.toThrow('disk');
    expect(h.report).not.toHaveBeenCalled();
  });

  it('xong hoặc lỗi tạm: không ghi thông báo', async () => {
    const rej = memoryRejections();
    const outbox = createSyncOutbox(async () => [row(OUTBOX_ENTITY.lesson, lesson, 'id1')], handlers(), rej.store);
    const [record] = await outbox.pending('u');
    await outbox.settle('u', record!, done);
    await outbox.settle('u', record!, { kind: 'retry', code: 'INTERNAL_ERROR' });
    expect(rej.items).toEqual([]);
  });
});
