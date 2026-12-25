import { describe, expect, it } from 'vitest';
import { createTestDatabase } from '../../../test/createTestDatabase';
import type { ListeningResult, ListeningSubmitInput } from '../application/types';
import { createWatermelonListeningContentCache, createWatermelonListeningOutbox } from './WatermelonListeningStores';

const input = (sessionId: string): ListeningSubmitInput => ({ sessionId, clipId: 'c1', answers: [{ questionId: 'q1', selectedAnswer: 'B' }] });
const result = (sessionId: string): ListeningResult => ({
  sessionId, clipId: 'c1', correctCount: 1, totalQuestions: 1, stars: 5, previousBest: 0, starsAdded: 5, completedAt: 'x', results: [], transcript: [],
});

describe('WatermelonListeningOutbox', () => {
  it('một dòng cho mỗi phiên (ghi lại cùng sessionId không nhân đôi), lọc theo user', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonListeningOutbox(async () => db);
    await outbox.enqueue('u1', input('s1'));
    await outbox.enqueue('u1', input('s1'));
    await outbox.enqueue('u2', input('s2'));
    expect((await outbox.pending('u1')).map((p) => p.sessionId)).toEqual(['s1']);
  });

  it('failed vẫn chờ gửi lại; synced thì hết chờ và lưu kết quả', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonListeningOutbox(async () => db);
    await outbox.enqueue('u1', input('s1'));
    await outbox.markFailed('u1', 's1', 'NETWORK_ERROR');
    expect(await outbox.pending('u1')).toHaveLength(1);
    expect(await outbox.result('u1', 's1')).toBeNull();
    await outbox.markSynced('u1', 's1', result('s1'));
    expect(await outbox.pending('u1')).toHaveLength(0);
    expect(await outbox.result('u1', 's1')).toMatchObject({ stars: 5 });
  });

  it('discard: bỏ đúng phiên bị từ chối, phiên khác vẫn chờ', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonListeningOutbox(async () => db);
    await outbox.enqueue('u1', input('s1'));
    await outbox.enqueue('u1', input('s2'));
    await outbox.discard('u1', 's1');
    expect((await outbox.pending('u1')).map((p) => p.sessionId)).toEqual(['s2']);
  });

  it('không lẫn với outbox của Lesson (khác entity_table)', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonListeningOutbox(async () => db);
    await outbox.enqueue('u1', input('s1'));
    const { createWatermelonLessonOutbox } = await import('../../lesson/infrastructure/WatermelonLessonStores');
    expect(await createWatermelonLessonOutbox(async () => db).pending('u1')).toHaveLength(0);
  });
});

describe('WatermelonListeningContentCache', () => {
  it('lưu và đọc lại chủ đề, danh sách bài, bài; tách theo user', async () => {
    const db = createTestDatabase();
    const cache = createWatermelonListeningContentCache(async () => db);
    await cache.saveTopics('u1', 'A2', [{ topic: 'Travel', clipCount: 1, completedCount: null, bestStars: null }]);
    await cache.saveClips('u1', 'Travel', 'A2', []);
    expect(await cache.loadTopics('u1', 'A2')).toHaveLength(1);
    expect(await cache.loadTopics('u2', 'A2')).toBeUndefined();
    expect(await cache.loadClips('u1', 'travel', 'A2')).toEqual([]);
    expect(await cache.loadClip('u1', 'c1')).toBeUndefined();
  });
});
