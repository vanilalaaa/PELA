import type { Database } from '@nozbe/watermelondb';
import type { AppReportOutbox } from '../application/AppReportOutbox';
import type { AppReportInput } from '../application/types';

/** Hàng chờ báo lỗi trên `database.localStorage`, một khóa cho mỗi người dùng. */
export function createWatermelonAppReportOutbox(getDatabase: () => Promise<Database>): AppReportOutbox {
  const key = (userId: string) => `appReport.outbox.${userId}`;
  return {
    async list(userId) {
      const raw = await (await getDatabase()).localStorage.get<unknown>(key(userId));
      return Array.isArray(raw) ? (raw as AppReportInput[]) : [];
    },
    async replace(userId, items) {
      await (await getDatabase()).localStorage.set(key(userId), items);
    },
  };
}
