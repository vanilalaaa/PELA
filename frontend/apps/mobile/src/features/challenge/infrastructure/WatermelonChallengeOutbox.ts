import type { Database } from '@nozbe/watermelondb';
import type { ChallengeOutbox } from '../application/ChallengeOutbox';
import type { ChallengeSubmission } from '../application/challengeSession';

/** Hàng chờ trên `database.localStorage`, một khoá cho mỗi người dùng để không ghi đè nhau. */
export function createWatermelonChallengeOutbox(getDatabase: () => Promise<Database>): ChallengeOutbox {
  const key = (userId: string) => `challenge.outbox.${userId}`;
  return {
    async list(userId) {
      const raw = await (await getDatabase()).localStorage.get<unknown>(key(userId));
      return Array.isArray(raw) ? (raw as ChallengeSubmission[]) : [];
    },
    async replace(userId, items) {
      await (await getDatabase()).localStorage.set(key(userId), items);
    },
  };
}
