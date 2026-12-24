import type { Database } from '@nozbe/watermelondb';
import type { SyncRejection, SyncRejectionStore } from '../application/syncRejections';

const key = (userId: string) => `sync.rejections.${userId}`;
/** Giữ tối đa bấy nhiêu thông báo chưa xem cho mỗi người học (cũ nhất bị bỏ trước). */
export const MAX_REJECTIONS = 100;

const isRejection = (v: unknown): v is SyncRejection =>
  !!v && typeof v === 'object' && typeof (v as SyncRejection).recordId === 'string' && typeof (v as SyncRejection).kind === 'string' && typeof (v as SyncRejection).code === 'string';

/** Thông báo bị từ chối trên `database.localStorage`, một khoá cho mỗi người học. */
export function createWatermelonSyncRejections(getDatabase: () => Promise<Database>): SyncRejectionStore {
  const read = async (db: Database, userId: string) => {
    const raw = await db.localStorage.get<unknown>(key(userId));
    return Array.isArray(raw) ? raw.filter(isRejection) : [];
  };
  return {
    async add(userId, rejection) {
      const db = await getDatabase();
      const list = (await read(db, userId)).filter((r) => r.recordId !== rejection.recordId);
      await db.localStorage.set(key(userId), [...list, rejection].slice(-MAX_REJECTIONS));
    },
    list: async (userId) => read(await getDatabase(), userId),
    async dismiss(userId, recordIds) {
      const db = await getDatabase();
      const drop = new Set(recordIds);
      await db.localStorage.set(key(userId), (await read(db, userId)).filter((r) => !drop.has(r.recordId)));
    },
  };
}
