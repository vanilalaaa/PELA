import { Q, type Database } from '@nozbe/watermelondb';
import type { WritingDraft as DraftRecord } from '../../../core/infrastructure/database/models';
import { readDraftAcks } from '../../sync/infrastructure/WatermelonDraftAcks';
import type { WritingDraft, WritingDraftStore, WritingPromptChoice } from '../application';
import { findAllDraftOutbox, findDraftOutbox, prepareDraftOutbox, upsertPayload } from './draftOutbox';

const TABLE = 'writing_draft';

const parsePrompt = (json: string | null): WritingPromptChoice | null => {
  if (!json) return null;
  try {
    return JSON.parse(json) as WritingPromptChoice;
  } catch {
    return null;
  }
};

const toDraft = (r: DraftRecord): WritingDraft => ({
  draftId: r.id,
  userId: r.userId,
  // Bản ghi trước v2 không có submission_id: dùng id nháp (cũng là UUID do client sinh).
  submissionId: r.submissionId ?? r.id,
  prompt: parsePrompt(r.promptJson),
  topic: r.topic,
  title: r.title ?? null,
  text: r.content,
  wordCount: r.wordCount,
  status: r.status === 'quota_held' ? 'quotaHeld' : r.status === 'submitted' ? 'submitted' : 'editing',
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

const apply = (r: DraftRecord, d: WritingDraft) => {
  r.userId = d.userId;
  r.submissionId = d.submissionId;
  r.promptId = d.prompt?.questionId ?? d.prompt?.ragCacheId ?? null;
  r.promptJson = d.prompt ? JSON.stringify(d.prompt) : null;
  r.topic = d.topic;
  r.title = d.title;
  r.cefrLevel = null;
  r.content = d.text;
  r.wordCount = d.wordCount;
  r.status = d.status === 'quotaHeld' ? 'quota_held' : d.status === 'submitted' ? 'submitted' : 'draft';
  r.createdAt = new Date(d.createdAt);
  r.updatedAt = new Date(d.updatedAt);
};

/**
 * Nháp Writing trên bảng `writing_draft`, đồng bộ qua outbox (UC-14): mỗi lần lưu hay bỏ ghi nháp và bản ghi outbox trong
 * cùng một batch. `baseUpdatedAt` lấy từ bản server đã xác nhận gần nhất (K31). Id bản ghi = `draftId`. Cột `status`: `draft`,
 * `quota_held`, `submitted` (bản chụp bài đã nộp, GAP-10; cột chuỗi nên không cần migration).
 */
export function createWatermelonWritingDraftStore(getDatabase: () => Promise<Database>): WritingDraftStore {
  const find = async (db: Database, userId: string, draftId: string) => {
    const rows = await db.get<DraftRecord>(TABLE).query(Q.where('id', draftId), Q.where('user_id', userId)).fetch();
    return rows[0] ?? null;
  };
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
        const existing = await find(db, draft.userId, draft.draftId);
        const row = existing
          ? existing.prepareUpdate((r) => apply(r, draft))
          : db.get<DraftRecord>(TABLE).prepareCreate((r) => {
              r._raw.id = draft.draftId;
              apply(r, draft);
            });
        if (sync === 'clear') {
          // Đã nộp với submissionId = draftId: lệnh lưu/xóa còn chờ sẽ bị server từ chối, bỏ hết, không gửi gì.
          const pending = await findAllDraftOutbox(db, draft.userId, draft.draftId);
          await db.batch(row, ...pending.map((o) => o.prepareDestroyPermanently()));
          return;
        }
        const payload = sync === 'delete' ? { draftId: draft.draftId } : upsertPayload(draft, base);
        const outbox = prepareDraftOutbox(db, await findDraftOutbox(db, draft.userId, draft.draftId), draft.userId, draft.draftId, sync, payload);
        await db.batch(row, outbox);
      });
    },
    async remove(userId, draftId) {
      const db = await getDatabase();
      await db.write(async () => {
        const r = await find(db, userId, draftId);
        const outbox = prepareDraftOutbox(db, await findDraftOutbox(db, userId, draftId), userId, draftId, 'delete', { draftId });
        await db.batch(...(r ? [r.prepareDestroyPermanently()] : []), outbox);
      });
    },
    async removeSnapshot(userId, draftId) {
      const db = await getDatabase();
      await db.write(async () => {
        const r = await find(db, userId, draftId);
        if (r?.status === 'submitted') await r.destroyPermanently();
      });
    },
  };
}
