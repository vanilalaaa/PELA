import { describe, expect, it } from 'vitest';
import { createTestDatabase } from '../../../test/createTestDatabase';
import { createWatermelonLessonOutbox } from '../../lesson/infrastructure/WatermelonLessonStores';
import { createWatermelonListeningOutbox } from '../../listening/infrastructure/WatermelonListeningStores';
import { createWatermelonAppReportOutbox } from '../../settings/infrastructure/WatermelonAppReportOutbox';
import { createWatermelonOutboxRows } from './WatermelonOutboxRows';

const lesson = (sessionId: string) => ({ sessionId, lessonId: 'l1', startedAt: 'x', completedAt: null, answers: [] });

describe('WatermelonOutboxRows', () => {
  it('đọc mọi tính năng của đúng người học; id = entity_id; bỏ dòng đã đồng bộ hoặc bị từ chối', async () => {
    const db = createTestDatabase();
    const lessons = createWatermelonLessonOutbox(async () => db);
    const listening = createWatermelonListeningOutbox(async () => db);
    const reports = createWatermelonAppReportOutbox(async () => db);
    await lessons.enqueue('u1', lesson('s1'));
    await listening.enqueue('u1', { sessionId: 's2', clipId: 'c', answers: [] });
    await reports.enqueue('u1', { reportId: 'r3', category: 'bug', message: 'x', source: 'settings', context: {}, questionId: null, clipId: null });
    await lessons.enqueue('u2', lesson('other'));
    await lessons.enqueue('u1', lesson('s4'));
    await lessons.markRejected('u1', 's4', 'VALIDATION_FAILED');
    await listening.enqueue('u1', { sessionId: 's5', clipId: 'c', answers: [] });
    await listening.markFailed('u1', 's5', 'NETWORK_ERROR');
    const rows = await createWatermelonOutboxRows(async () => db)('u1');
    expect(rows.map((r) => r.id).sort()).toEqual(['r3', 's1', 's2', 's5']);
    expect(rows.find((r) => r.id === 's1')).toMatchObject({ entityTable: 'lesson_session', payload: { lessonId: 'l1' } });
    expect(rows.every((r) => !Number.isNaN(Date.parse(r.createdAt)))).toBe(true);
  });
});
