import type { Database } from '@nozbe/watermelondb';
import { readOwnSnapshot, type SnapshotStore } from '../../application/snapshot';

/**
 * Ảnh chụp trên `database.localStorage` của WatermelonDB, kèm userId (một bản cho mỗi khoá).
 * Tạm thời: thay bằng bảng WatermelonDB khi làm đồng bộ (docs/backlog.md).
 */
export function createWatermelonSnapshotStore<T>(
  getDatabase: () => Promise<Database>,
  key: string,
  parse: (raw: unknown) => T | null,
): SnapshotStore<T> {
  return {
    async load(userId) {
      const db = await getDatabase();
      return readOwnSnapshot(await db.localStorage.get<unknown>(key), userId, parse);
    },
    async save(userId, value) {
      const db = await getDatabase();
      await db.localStorage.set(key, { userId, value });
    },
    async clear() {
      const db = await getDatabase();
      await db.localStorage.remove(key);
    },
  };
}
