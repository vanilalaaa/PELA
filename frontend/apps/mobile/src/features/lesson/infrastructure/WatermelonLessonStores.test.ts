import { describe, expect, it } from 'vitest';
import { createTestDatabase } from '../../../test/createTestDatabase';
import { createWatermelonLessonOutbox } from './WatermelonLessonStores';
import type { LessonSubmitInput } from '../application/types';

const input = (sessionId: string): LessonSubmitInput => ({
  sessionId,
  lessonId: 'l1',
  startedAt: 'a',
  completedAt: 'b',
  answers: [{ questionId: 'q1', answer: 'x', answeredAt: 'b', attemptNo: 1 }],
});

describe('WatermelonLessonOutbox', () => {
  it('ghi một dòng cho mỗi phiên (ghi lại cùng sessionId không nhân đôi), lọc theo user', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonLessonOutbox(async () => db);
    await outbox.enqueue('u1', input('s1'));
    await outbox.enqueue('u1', input('s1'));
    await outbox.enqueue('u2', input('s2'));
    expect((await outbox.pending('u1')).map((p) => p.sessionId)).toEqual(['s1']);
  });

  it('failed vẫn chờ gửi lại; synced thì hết chờ', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonLessonOutbox(async () => db);
    await outbox.enqueue('u1', input('s1'));
    await outbox.markFailed('u1', 's1', 'NETWORK_ERROR');
    expect(await outbox.pending('u1')).toHaveLength(1);
    await outbox.markSynced('u1', 's1', { lessonId: 'l1', correctCount: 1, totalCount: 1, starsEarned: 5, starsAdded: 2 });
    expect(await outbox.pending('u1')).toHaveLength(0);
  });

  it('rejected: giữ bản ghi kèm mã lỗi nhưng không chờ gửi lại', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonLessonOutbox(async () => db);
    await outbox.enqueue('u1', input('s1'));
    await outbox.enqueue('u1', input('s2'));
    await outbox.markRejected('u1', 's1', 'LESSON_INCOMPLETE');
    expect((await outbox.pending('u1')).map((p) => p.sessionId)).toEqual(['s2']);
    expect(await outbox.isRejected('u1', 's1')).toBe(true);
    expect(await outbox.isRejected('u1', 's2')).toBe(false);
  });

  it('discard: bỏ đúng phiên quá hạn, phiên khác vẫn chờ', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonLessonOutbox(async () => db);
    await outbox.enqueue('u1', input('s1'));
    await outbox.enqueue('u1', input('s2'));
    await outbox.discard('u1', 's1');
    expect((await outbox.pending('u1')).map((p) => p.sessionId)).toEqual(['s2']);
  });
});
