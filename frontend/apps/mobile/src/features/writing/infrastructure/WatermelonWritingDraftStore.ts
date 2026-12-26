import { Q, type Database } from '@nozbe/watermelondb';
import type { WritingDraft as DraftRecord } from '../../../core/infrastructure/database/models';
import { readDraftAcks } from '../../sync/infrastructure/WatermelonDraftAcks';
import type { WritingDraftStore } from '../application';
import { deletePayload, findAllDraftOutbox, findDraftOutbox, prepareDraftOutbox, upsertPayload } from './draftOutbox';
import { findDraftRow, prepareDraftRow, TABLE, toDraft } from './draftRecord';

/**
 * Nháp Writing trên bảng `writing_draft`, đồng bộ qua outbox (UC-14): mỗi lần lưu hay bỏ ghi nháp và bản ghi outbox trong
 * cùng một batch. `baseUpdatedAt` lấy từ bản server đã xác nhận gần nhất (K31). Id bản ghi = `draftId`. Cột `status`: `draft`,
 * `quota_held`, `submitted` (bản chụp bài đã nộp, GAP-10; cột chuỗi nên không cần migration).
 */
export function createWatermelonWritingDraftStore(getDatabase: () => Promise<Database>): WritingDraftStore {
  const find = findDraftRow;
  return {
    async list(userId) {
      const db = await getDatabase();
      const rows = await db
        .get<DraftRecord>(TABLE)
        .query(Q.where('user_id', userId), Q.where('status', Q.notEq('submitted')), Q.sortBy('updated_at', Q.desc))
        .fetch();
      return rows.map(toDraft);
    },
    async findBySubmission(userId, submissionId) {
      const db = await getDatabase();
      const rows = await db.get<DraftRecord>(TABLE).query(Q.where('user_id', userId), Q.where('submission_id', submissionId)).fetch();
      return rows[0] ? toDraft(rows[0]) : null;
    },
    async get(userId, draftId) {
      const r = await find(await getDatabase(), userId, draftId);
      return r ? toDraft(r) : null;
    },
    async save(draft, sync) {
      const db = await getDatabase();
      const base = (await readDraftAcks(db, draft.userId))[draft.draftId]?.updatedAt ?? null;
      await db.write(async () => {
        const row = prepareDraftRow(db, await find(db, draft.userId, draft.draftId), draft);
        if (sync === 'clear') {
          // Đã nộp với submissionId = draftId: lệnh lưu/xóa còn chờ sẽ bị server từ chối, bỏ hết, không gửi gì.
          const pending = await findAllDraftOutbox(db, draft.userId, draft.draftId);
          await db.batch(row, ...pending.map((o) => o.prepareDestroyPermanently()));
          return;
        }
        const payload = sync === 'delete' ? deletePayload(draft.draftId, base) : upsertPayload(draft, base);
        const outbox = prepareDraftOutbox(db, await findDraftOutbox(db, draft.userId, draft.draftId), draft.userId, draft.draftId, sync, payload);
        await db.batch(row, outbox);
      });
    },
    async remove(userId, draftId) {
      const db = await getDatabase();
      const base = (await readDraftAcks(db, userId))[draftId]?.updatedAt ?? null;
      await db.write(async () => {
        const r = await find(db, userId, draftId);
        const outbox = prepareDraftOutbox(db, await findDraftOutbox(db, userId, draftId), userId, draftId, 'delete', deletePayload(draftId, base));
        await db.batch(...(r ? [r.prepareDestroyPermanently()] : []), outbox);
      });
    },
    async restoreSnapshot(userId, submissionId, restore) {
      const db = await getDatabase();
      // Đọc bản chụp, tạo nháp mới và bỏ bản chụp trong cùng một lần ghi: hai màn (Đang chấm, tab Đã nộp) cùng gọi thì lần sau
      // không còn bản chụp, trả null; lỗi giữa chừng không để lại nửa chừng.
      return db.write(async () => {
        const rows = await db.get<DraftRecord>(TABLE).query(Q.where('user_id', userId), Q.where('submission_id', submissionId)).fetch();
        const snapshot = rows.find((r) => r.status === 'submitted');
        if (!snapshot) return null;
        const restored = restore(toDraft(snapshot));
        const outbox = prepareDraftOutbox(db, null, userId, restored.draftId, 'upsert', upsertPayload(restored, null));
        await db.batch(snapshot.prepareDestroyPermanently(), prepareDraftRow(db, null, restored), outbox);
        return restored;
      });
    },
    async removeSnapshot(userId, draftId) {
      const db = await getDatabase();
      await db.write(async () => {
        const r = await find(db, userId, draftId);
        if (r?.status === 'submitted') await r.destroyPermanently();
      });
    },
    async forget(userId, draftId) {
      const db = await getDatabase();
      await db.write(async () => {
        const r = await find(db, userId, draftId);
        const pending = await findAllDraftOutbox(db, userId, draftId);
        await db.batch(...(r ? [r.prepareDestroyPermanently()] : []), ...pending.map((o) => o.prepareDestroyPermanently()));
      });
    },
  };
}
