import type { Database } from '@nozbe/watermelondb';
import type { LevelProgressStore } from '../application/LevelRepository';

const KEY = 'level.progress';

/** Lượt Level-Up dở trên `database.localStorage`, theo userId (như Placement). */
export function createWatermelonLevelProgressStore(getDatabase: () => Promise<Database>): LevelProgressStore {
  return {
    async load(userId) {
      const s = await (await getDatabase()).localStorage.get<{ userId: string; progress: unknown }>(KEY);
      return s && s.userId === userId ? s.progress : null;
    },
    save: async (userId, progress) => (await getDatabase()).localStorage.set(KEY, { userId, progress }),
    clear: async () => (await getDatabase()).localStorage.remove(KEY),
  };
}
