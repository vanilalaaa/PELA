import { Q, type Database } from '@nozbe/watermelondb';
import { Outbox } from '../../../core/infrastructure/database/models';
import type { AppReportOutbox } from '../application/AppReportOutbox';
import type { AppReportInput } from '../application/types';

/** Bảng outbox: một dòng cho mỗi báo lỗi chờ gửi (entity_table = app_report, entity_id = reportId). */
export const APP_REPORT_ENTITY = 'app_report';

/** Khoá cũ: hàng chờ từng nằm trên `database.localStorage`, một khoá cho mỗi người dùng. */
const legacyKey = (userId: string) => `appReport.outbox.${userId}`;

const isReport = (i: unknown): i is AppReportInput => !!i && typeof (i as AppReportInput).reportId === 'string';

/** Hàng chờ trên bảng `outbox` (BR-13), ghi và xoá từng dòng theo `reportId`. */
export function createWatermelonAppReportOutbox(getDatabase: () => Promise<Database>): AppReportOutbox {
  const rows = (db: Database, userId: string, reportId?: string) =>
    db
      .get<Outbox>('outbox')
      .query(
        Q.where('user_id', userId),
        Q.where('entity_table', APP_REPORT_ENTITY),
        ...(reportId ? [Q.where('entity_id', reportId)] : []),
        Q.sortBy('created_at', Q.asc),
      )
      .fetch();

  /** created_at tăng ngặt (mili giây), vì nhiều dòng cùng mili giây sẽ mất thứ tự khi sắp xếp. */
  let lastStamp = 0;
  const nextStamp = () => (lastStamp = Math.max(Date.now(), lastStamp + 1));

  const create = (db: Database, userId: string, input: AppReportInput, createdAt: number) =>
    db.get<Outbox>('outbox').prepareCreate((o) => {
      o.userId = userId;
      o.entityTable = APP_REPORT_ENTITY;
      o.entityId = input.reportId;
      o.operation = 'create';
      o.payload = input as unknown as Record<string, unknown>;
      o.status = 'pending';
      o.retryCount = 0;
      o.createdAt = new Date(createdAt);
    });

  /** Thêm các báo cáo chưa có; kiểm tra và ghi trong cùng một `write` nên hai lời gọi song song không tạo dòng trùng. */
  const insertMissing = (db: Database, userId: string, items: AppReportInput[]) =>
    db.write(async () => {
      const have = new Set((await rows(db, userId)).map((r) => r.entityId));
      const fresh = items.filter((i, n) => !have.has(i.reportId) && items.findIndex((j) => j.reportId === i.reportId) === n);
      if (fresh.length > 0) await db.batch(...fresh.map((i) => create(db, userId, i, nextStamp())));
    });

  /** Chuyển hàng chờ ở localStorage sang bảng outbox, một lần cho mỗi người dùng, rồi xoá khoá cũ. */
  const migrations = new Map<string, Promise<void>>();
  const adoptLegacy = (db: Database, userId: string): Promise<void> => {
    let run = migrations.get(userId);
    if (!run) {
      run = (async () => {
        const raw = await db.localStorage.get<unknown>(legacyKey(userId));
        if (raw === undefined || raw === null) return;
        await insertMissing(db, userId, Array.isArray(raw) ? raw.filter(isReport) : []);
        await db.localStorage.remove(legacyKey(userId));
      })().catch((e: unknown) => {
        migrations.delete(userId); // thử lại lần sau, không mất dữ liệu cũ
        throw e;
      });
      migrations.set(userId, run);
    }
    return run;
  };

  return {
    async enqueue(userId, input) {
      const db = await getDatabase();
      await adoptLegacy(db, userId);
      await insertMissing(db, userId, [input]);
    },
    async pending(userId) {
      const db = await getDatabase();
      await adoptLegacy(db, userId);
      return (await rows(db, userId)).filter((r) => r.status === 'pending' || r.status === 'failed').map((r) => r.payload as unknown as AppReportInput);
    },
    async remove(userId, reportId) {
      const db = await getDatabase();
      await db.write(async () => {
        const found = await rows(db, userId, reportId);
        if (found.length > 0) await db.batch(...found.map((r) => r.prepareDestroyPermanently()));
      });
    },
  };
}
