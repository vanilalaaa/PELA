import type { Database } from '@nozbe/watermelondb';
import type { FinalTestProgressStore } from '../application/FinalTestProgressStore';

const key = (userId: string, topicId: string) => `finalTest.progress.${userId}.${topicId}`;

/** Lượt Final Test dở trên `database.localStorage` (tạm thời, như Placement; xem docs/backlog.md). */
export function createWatermelonFinalTestProgressStore(getDatabase: () => Promise<Database>): FinalTestProgressStore {
  return {
    load: async (u, t) => (await getDatabase()).localStorage.get<unknown>(key(u, t)),
    save: async (u, t, p) => (await getDatabase()).localStorage.set(key(u, t), p),
    clear: async (u, t) => (await getDatabase()).localStorage.remove(key(u, t)),
  };
}
