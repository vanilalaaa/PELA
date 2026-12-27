import { Q, type Database } from '@nozbe/watermelondb';
import { Outbox } from '../../../core/infrastructure/database/models';
import type { ChallengeOutbox } from '../application/ChallengeOutbox';
import type { ChallengeSubmission } from '../application/challengeSession';

/** Bảng outbox: một dòng cho mỗi phiên Thử thách đã xong (entity_table = challenge_session, entity_id = sessionId). */
export const CHALLENGE_ENTITY = 'challenge_session';

/** Khoá cũ: hàng chờ từng nằm trên `database.localStorage`, một khoá cho mỗi người dùng. */
const legacyKey = (userId: string) => `challenge.outbox.${userId}`;

/** Payload chỉ có đáp án thô (BR-23), cùng phiên do app sinh offline nếu có (UC-21 A1). */
const payloadOf = (s: ChallengeSubmission): ChallengeSubmission =>
  s.offlineSession ? { sessionId: s.sessionId, answers: s.answers, offlineSession: s.offlineSession } : { sessionId: s.sessionId, answers: s.answers };

/** Hàng chờ trên bảng `outbox` (BR-13): payload chỉ có đáp án thô (BR-23). */
export function createWatermelonChallengeOutbox(getDatabase: () => Promise<Database>): ChallengeOutbox {
  const rowOf = async (db: Database, userId: string, sessionId: string) =>
    (
      await db
        .get<Outbox>('outbox')
        .query(Q.where('user_id', userId), Q.where('entity_table', CHALLENGE_ENTITY), Q.where('entity_id', sessionId))
        .fetch()
    )[0] ?? null;

  /**
   * created_at tăng ngặt (mili giây): `pending()` sắp theo created_at, nhiều dòng cùng mili giây (vd. chuyển hàng chờ cũ trong
   * một lần ghi gộp) sẽ mất thứ tự (GAP-147). Cùng cách với `WatermelonAppReportOutbox`.
   */
  let lastStamp = 0;
  const nextStamp = () => (lastStamp = Math.max(Date.now(), lastStamp + 1));

  const create = (db: Database, userId: string, s: ChallengeSubmission) =>
    db.get<Outbox>('outbox').prepareCreate((o) => {
      o.userId = userId;
      o.entityTable = CHALLENGE_ENTITY;
      o.entityId = s.sessionId;
      o.operation = 'create';
      o.payload = payloadOf(s) as unknown as Record<string, unknown>;
      o.status = 'pending';
      o.retryCount = 0;
      o.createdAt = new Date(nextStamp());
    });

  /** Chuyển bài đang chờ ở localStorage sang bảng outbox, một lần cho mỗi người dùng, rồi xoá khoá cũ. */
  const migrated = new Set<string>();
  const adoptLegacy = async (db: Database, userId: string) => {
    if (migrated.has(userId)) return;
    const raw = await db.localStorage.get<unknown>(legacyKey(userId));
    if (raw !== undefined && raw !== null) {
      const items = (Array.isArray(raw) ? raw : []).filter(
        (i): i is ChallengeSubmission => !!i && typeof i.sessionId === 'string' && Array.isArray(i.answers),
      );
      const existing = new Set(
        (await db.get<Outbox>('outbox').query(Q.where('user_id', userId), Q.where('entity_table', CHALLENGE_ENTITY)).fetch()).map((r) => r.entityId),
      );
      const fresh = items.filter((i) => !existing.has(i.sessionId));
      if (fresh.length > 0) await db.write(async () => db.batch(...fresh.map((i) => create(db, userId, i))));
      for (const i of items) {
        const code = (i as { rejectedCode?: unknown }).rejectedCode;
        if (typeof code === 'string' && fresh.includes(i)) await markRejected(db, userId, i.sessionId, code);
      }
      await db.localStorage.remove(legacyKey(userId));
    }
    migrated.add(userId);
  };

  const markRejected = async (db: Database, userId: string, sessionId: string, code: string) => {
    const row = await rowOf(db, userId, sessionId);
    if (!row) return;
    await db.write(async () => {
      await row.update((o) => {
        o.status = 'rejected';
        o.errorMessage = code;
      });
    });
  };

  return {
    async enqueue(userId, submission) {
      const db = await getDatabase();
      await adoptLegacy(db, userId);
      const row = await rowOf(db, userId, submission.sessionId);
      await db.write(async () => {
        if (!row) {
          await db.batch(create(db, userId, submission));
          return;
        }
        await row.update((o) => {
          o.payload = payloadOf(submission) as unknown as Record<string, unknown>;
          o.status = 'pending';
          o.errorMessage = null;
        });
      });
    },
    async pending(userId) {
      const db = await getDatabase();
      await adoptLegacy(db, userId);
      const rows = await db
        .get<Outbox>('outbox')
        .query(Q.where('user_id', userId), Q.where('entity_table', CHALLENGE_ENTITY), Q.where('status', Q.oneOf(['pending', 'failed'])), Q.sortBy('created_at', Q.asc))
        .fetch();
      return rows.map((r) => r.payload as unknown as ChallengeSubmission);
    },
    async markRejected(userId, sessionId, code) {
      await markRejected(await getDatabase(), userId, sessionId, code);
    },
    async rejectedCode(userId, sessionId) {
      const db = await getDatabase();
      await adoptLegacy(db, userId);
      const row = await rowOf(db, userId, sessionId);
      return row?.status === 'rejected' ? (row.errorMessage ?? 'REJECTED') : null;
    },
    async remove(userId, sessionId) {
      const db = await getDatabase();
      const row = await rowOf(db, userId, sessionId);
      if (!row) return;
      await db.write(async () => {
        await row.destroyPermanently();
      });
    },
  };
}
