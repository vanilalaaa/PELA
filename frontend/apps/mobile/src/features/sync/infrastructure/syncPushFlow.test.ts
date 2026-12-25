import { describe, expect, it } from 'vitest';
import { createTestDatabase } from '../../../test/createTestDatabase';
import { createWatermelonLessonOutbox } from '../../lesson/infrastructure/WatermelonLessonStores';
import { createSyncOutbox, type SyncFateHandlers } from '../application/outboxRecords';
import { pushOutbox } from '../application/syncPush';
import type { SyncPushRecord, SyncPushResult } from '../application/syncPushTypes';
import { createWatermelonOutboxRows } from './WatermelonOutboxRows';
import { createWatermelonSyncRejections } from './WatermelonSyncRejections';

const lesson = (sessionId: string) => ({ sessionId, lessonId: 'l1', startedAt: 'x', completedAt: null, answers: [] });

describe('outbox theo người học khi đổi tài khoản (BR-13, SEC-4)', () => {
  it('người sau không gửi bản ghi của người trước; người trước đăng nhập lại thì gửi đúng bản của mình', async () => {
    const db = createTestDatabase();
    const lessons = createWatermelonLessonOutbox(async () => db);
    // A làm bài khi offline rồi đăng xuất (không có mạng); B đăng nhập trên cùng máy và làm bài.
    await lessons.enqueue('A', lesson('a1'));
    await lessons.enqueue('B', lesson('b1'));

    let signedIn = 'B';
    const sent: { token: string; ids: string[] }[] = [];
    const source = {
      push: async (_d: string, records: SyncPushRecord[]): Promise<SyncPushResult> => {
        sent.push({ token: signedIn, ids: records.map((r) => r.id) });
        return {
          syncId: 's', status: 'success', recordsSynced: records.length, syncStartedAt: 'a', syncCompletedAt: 'b',
          canonical: { starTotal: 0, currentStreak: 0, longestStreak: 0 },
          results: records.map((r) => ({ id: r.id, kind: r.kind, status: 'accepted' as const, outcome: null, error: null })),
        };
      },
    };
    const handlers: SyncFateHandlers = {
      lesson: (userId, input, fate) => (fate.kind === 'done' ? lessons.markSynced(userId, input.sessionId, { lessonId: 'l1' } as never) : Promise.resolve()),
      challenge: async () => undefined,
      listening: async () => undefined,
      report: async () => undefined,
      writingDraft: async () => undefined,
    };
    const deps = { source, outbox: createSyncOutbox(createWatermelonOutboxRows(async () => db), handlers, createWatermelonSyncRejections(async () => db)), deviceId: { get: async () => 'dev' }, isCurrentUser: (u: string) => u === signedIn };

    await pushOutbox(deps, 'B');
    expect(sent).toEqual([{ token: 'B', ids: ['b1'] }]);
    expect((await lessons.pending('A')).map((p) => p.sessionId)).toEqual(['a1']);
    expect(await lessons.pending('B')).toEqual([]);

    // Worker còn chạy lượt cũ cho A sau khi B đã đăng nhập: bị chặn, không gửi gì.
    await expect(pushOutbox(deps, 'A')).rejects.toThrow('SYNC_USER_CHANGED');
    expect(sent).toHaveLength(1);

    signedIn = 'A';
    await pushOutbox(deps, 'A');
    expect(sent[1]).toEqual({ token: 'A', ids: ['a1'] });
    expect(await lessons.pending('A')).toEqual([]);
  });
});
