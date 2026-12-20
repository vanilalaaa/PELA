import { Q, type Database } from '@nozbe/watermelondb';
import { Outbox } from '../../../core/infrastructure/database/models';
import type { LessonContentCache, LessonOutbox, LessonProgressStore } from '../application/LessonStores';
import type { LessonResult, LessonSubmitInput } from '../application/types';

/** Bảng outbox: một dòng cho mỗi phiên học đã xong (entity_table = lesson_session, entity_id = sessionId). */
export const LESSON_ENTITY = 'lesson_session';

const contentKey = (userId: string, lessonId: string) => `lesson.content.${userId}.${lessonId}`;
const progressKey = (userId: string, lessonId: string) => `lesson.progress.${userId}.${lessonId}`;
const resultKey = (userId: string, sessionId: string) => `lesson.result.${userId}.${sessionId}`;

/**
 * Nội dung và phiên dở trên `database.localStorage` (tạm thời, như Placement). Thay bằng bảng WatermelonDB
 * khi làm đồng bộ (docs/backlog.md).
 */
export function createWatermelonLessonContentCache(getDatabase: () => Promise<Database>): LessonContentCache {
  return {
    load: async (userId, lessonId) => (await getDatabase()).localStorage.get<unknown>(contentKey(userId, lessonId)),
    save: async (userId, content) => (await getDatabase()).localStorage.set(contentKey(userId, content.lessonId), content),
  };
}

export function createWatermelonLessonProgressStore(getDatabase: () => Promise<Database>): LessonProgressStore {
  return {
    load: async (userId, lessonId) => (await getDatabase()).localStorage.get<unknown>(progressKey(userId, lessonId)),
    save: async (userId, lessonId, state) => (await getDatabase()).localStorage.set(progressKey(userId, lessonId), state),
    clear: async (userId, lessonId) => (await getDatabase()).localStorage.remove(progressKey(userId, lessonId)),
  };
}

/** Hàng đợi nộp bài trên bảng `outbox` (BR-13): payload chỉ có đáp án thô (BR-23). */
export function createWatermelonLessonOutbox(getDatabase: () => Promise<Database>): LessonOutbox {
  const rowOf = async (db: Database, userId: string, sessionId: string) =>
    (
      await db
        .get<Outbox>('outbox')
        .query(Q.where('user_id', userId), Q.where('entity_table', LESSON_ENTITY), Q.where('entity_id', sessionId))
        .fetch()
    )[0] ?? null;

  return {
    async enqueue(userId, input) {
      const db = await getDatabase();
      if (await rowOf(db, userId, input.sessionId)) return;
      await db.write(async () => {
        await db.get<Outbox>('outbox').create((o) => {
          o.userId = userId;
          o.entityTable = LESSON_ENTITY;
          o.entityId = input.sessionId;
          o.operation = 'create';
          o.payload = input as unknown as Record<string, unknown>;
          o.status = 'pending';
          o.retryCount = 0;
        });
      });
    },
    async pending(userId) {
      const db = await getDatabase();
      const rows = await db
        .get<Outbox>('outbox')
        .query(Q.where('user_id', userId), Q.where('entity_table', LESSON_ENTITY), Q.where('status', Q.oneOf(['pending', 'failed'])))
        .fetch();
      return rows.map((r) => r.payload as unknown as LessonSubmitInput);
    },
    async markSynced(userId, sessionId, result) {
      const db = await getDatabase();
      const row = await rowOf(db, userId, sessionId);
      await db.localStorage.set(resultKey(userId, sessionId), result);
      if (!row) return;
      await db.write(async () => {
        await row.update((o) => {
          o.status = 'synced';
          o.syncedAt = new Date();
          o.errorMessage = null;
        });
      });
    },
    async markFailed(userId, sessionId, message) {
      const db = await getDatabase();
      const row = await rowOf(db, userId, sessionId);
      if (!row) return;
      await db.write(async () => {
        await row.update((o) => {
          o.status = 'failed';
          o.retryCount = o.retryCount + 1;
          o.errorMessage = message;
        });
      });
    },
    async isRejected(userId, sessionId) {
      const row = await rowOf(await getDatabase(), userId, sessionId);
      return row?.status === 'rejected';
    },
    async markRejected(userId, sessionId, code) {
      const db = await getDatabase();
      const row = await rowOf(db, userId, sessionId);
      if (!row) return;
      await db.write(async () => {
        await row.update((o) => {
          o.status = 'rejected';
          o.errorMessage = code;
        });
      });
    },
    async discard(userId, sessionId) {
      const db = await getDatabase();
      const row = await rowOf(db, userId, sessionId);
      if (!row) return;
      await db.write(async () => {
        await row.destroyPermanently();
      });
    },
    result: async (userId, sessionId) => (await (await getDatabase()).localStorage.get<LessonResult>(resultKey(userId, sessionId))) ?? null,
  };
}
