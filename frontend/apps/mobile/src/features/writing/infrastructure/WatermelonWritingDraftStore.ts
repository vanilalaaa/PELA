import { Q, type Database } from '@nozbe/watermelondb';
import type { WritingDraft as DraftRecord } from '../../../core/infrastructure/database/models';
import type { WritingDraft, WritingDraftStore, WritingPromptChoice } from '../application';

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
 * Nháp Writing trên bảng `writing_draft` (chỉ ở máy, Release 1.0). Id bản ghi = `draftId`. Cột `status`: `draft`,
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
    async save(draft) {
      const db = await getDatabase();
      await db.write(async () => {
        const existing = await find(db, draft.userId, draft.draftId);
        if (existing) {
          await existing.update((r) => apply(r, draft));
          return;
        }
        await db.get<DraftRecord>(TABLE).create((r) => {
          r._raw.id = draft.draftId;
          apply(r, draft);
        });
      });
    },
    async remove(userId, draftId) {
      const db = await getDatabase();
      await db.write(async () => {
        const r = await find(db, userId, draftId);
        if (r) await r.destroyPermanently();
      });
    },
  };
}
