import { Q, type Database, type Model } from '@nozbe/watermelondb';
import type { WritingDraft as DraftRecord } from '../../../core/infrastructure/database/models';
import type { WritingDraft, WritingPromptChoice } from '../application';

export const TABLE = 'writing_draft';

const parsePrompt = (json: string | null): WritingPromptChoice | null => {
  if (!json) return null;
  try {
    return JSON.parse(json) as WritingPromptChoice;
  } catch {
    return null;
  }
};

export const toDraft = (r: DraftRecord): WritingDraft => ({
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

export const apply = (r: DraftRecord, d: WritingDraft) => {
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

export async function findDraftRow(db: Database, userId: string, draftId: string): Promise<DraftRecord | null> {
  const rows = await db.get<DraftRecord>(TABLE).query(Q.where('id', draftId), Q.where('user_id', userId)).fetch();
  return rows[0] ?? null;
}

/** Ghi nháp: có dòng rồi thì cập nhật, chưa có thì tạo với id = `draftId`. Trả thao tác để gộp vào batch của người gọi. */
export function prepareDraftRow(db: Database, existing: DraftRecord | null, draft: WritingDraft): Model {
  return existing
    ? existing.prepareUpdate((r) => apply(r, draft))
    : db.get<DraftRecord>(TABLE).prepareCreate((r) => {
        r._raw.id = draft.draftId;
        apply(r, draft);
      });
}
