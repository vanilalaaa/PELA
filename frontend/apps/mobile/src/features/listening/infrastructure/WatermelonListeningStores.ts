import { Q, type Database } from '@nozbe/watermelondb';
import { Outbox } from '../../../core/infrastructure/database/models';
import type { ListeningContentCache, ListeningOutbox } from '../application/ListeningStores';
import type { ListeningResult, ListeningSubmitInput } from '../application/types';

/** Bảng outbox: một dòng cho mỗi phiên nghe đã xong (entity_table = listening_session, entity_id = sessionId). */
export const LISTENING_ENTITY = 'listening_session';

const topicsKey = (userId: string, level: string) => `listening.topics.${userId}.${level}`;
const clipsKey = (userId: string, topic: string, level: string) => `listening.clips.${userId}.${level}.${topic.toLowerCase()}`;
const clipKey = (userId: string, clipId: string) => `listening.clip.${userId}.${clipId}`;
const resultKey = (userId: string, sessionId: string) => `listening.result.${userId}.${sessionId}`;

/** Nội dung đã tải trên `database.localStorage` (tạm thời như Lesson; thay bằng bảng WatermelonDB ở đợt đồng bộ, docs/backlog.md). */
export function createWatermelonListeningContentCache(getDatabase: () => Promise<Database>): ListeningContentCache {
  const get = async (key: string) => (await getDatabase()).localStorage.get<unknown>(key);
  const set = async (key: string, value: unknown) => (await getDatabase()).localStorage.set(key, value);
  return {
    loadTopics: (userId, level) => get(topicsKey(userId, level)),
    saveTopics: (userId, level, topics) => set(topicsKey(userId, level), topics),
    loadClips: (userId, topic, level) => get(clipsKey(userId, topic, level)),
    saveClips: (userId, topic, level, clips) => set(clipsKey(userId, topic, level), clips),
    loadClip: (userId, clipId) => get(clipKey(userId, clipId)),
    saveClip: (userId, clip) => set(clipKey(userId, clip.clipId), clip),
  };
}

/** Hàng đợi nộp đáp án trên bảng `outbox` (BR-13): payload chỉ có đáp án thô (BR-23). */
export function createWatermelonListeningOutbox(getDatabase: () => Promise<Database>): ListeningOutbox {
  const rowOf = async (db: Database, userId: string, sessionId: string) =>
    (
      await db
        .get<Outbox>('outbox')
        .query(Q.where('user_id', userId), Q.where('entity_table', LISTENING_ENTITY), Q.where('entity_id', sessionId))
        .fetch()
    )[0] ?? null;

  return {
    async enqueue(userId, input) {
      const db = await getDatabase();
      if (await rowOf(db, userId, input.sessionId)) return;
      await db.write(async () => {
        await db.get<Outbox>('outbox').create((o) => {
          o.userId = userId;
          o.entityTable = LISTENING_ENTITY;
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
        .query(Q.where('user_id', userId), Q.where('entity_table', LISTENING_ENTITY), Q.where('status', Q.oneOf(['pending', 'failed'])))
        .fetch();
      return rows.map((r) => r.payload as unknown as ListeningSubmitInput);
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
    async discard(userId, sessionId) {
      const db = await getDatabase();
      const row = await rowOf(db, userId, sessionId);
      if (!row) return;
      await db.write(async () => {
        await row.destroyPermanently();
      });
    },
    result: async (userId, sessionId) => (await (await getDatabase()).localStorage.get<ListeningResult>(resultKey(userId, sessionId))) ?? null,
  };
}
