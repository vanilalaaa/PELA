import { Q, type Database, type Model } from '@nozbe/watermelondb';
import { Outbox } from '../../../core/infrastructure/database/models';
import type { DraftDeletePayload, DraftUpsertPayload } from '../../sync/application/draftSync';
import { updateDraftAcks } from '../../sync/infrastructure/WatermelonDraftAcks';
import type { DraftSyncOp, DraftSyncState, WritingDraft } from '../application';
import { findDraftRow, prepareDraftRow, toDraft } from './draftRecord';

/** `entity_table` của nháp Writing trong outbox; `operation` `update` = `writing_draft`, `delete` = `writing_draft_delete`. */
export const DRAFT_ENTITY = 'writing_draft';

/** Nội dung gửi lên server của một nháp (đề chỉ gửi id; tiêu đề chỉ có ở bài tự do). */
export function upsertPayload(draft: Pick<WritingDraft, 'draftId' | 'prompt' | 'title' | 'text'>, baseUpdatedAt: string | null): DraftUpsertPayload {
  const p = draft.prompt;
  return {
    draftId: draft.draftId,
    promptSource: p ? p.promptSource : 'freeform',
    promptQuestionId: p?.promptSource === 'bank' ? (p.questionId ?? null) : null,
    ragCacheId: p?.promptSource === 'ai_generated' ? (p.ragCacheId ?? null) : null,
    // Bài tự do: chuỗi rỗng = không có tiêu đề (null nghĩa là giữ tiêu đề đang có trên server).
    title: p ? null : (draft.title ?? ''),
    text: draft.text,
    baseUpdatedAt,
  };
}

/** Lệnh xóa một nháp: kèm `baseUpdatedAt` chỉ khi máy đã có bản server xác nhận (nháp chưa từng đồng bộ thì không gửi). */
export function deletePayload(draftId: string, baseUpdatedAt: string | null): DraftDeletePayload {
  return baseUpdatedAt ? { draftId, baseUpdatedAt } : { draftId };
}

/** Mọi dòng outbox của một nháp (thường chỉ một): để bỏ hết khi nháp đã nộp với `submissionId = draftId`. */
export async function findAllDraftOutbox(db: Database, userId: string, draftId: string): Promise<Outbox[]> {
  return db.get<Outbox>('outbox').query(Q.where('user_id', userId), Q.where('entity_table', DRAFT_ENTITY), Q.where('entity_id', draftId)).fetch();
}

export async function findDraftOutbox(db: Database, userId: string, draftId: string): Promise<Outbox | null> {
  const rows = await db.get<Outbox>('outbox').query(Q.where('user_id', userId), Q.where('entity_table', DRAFT_ENTITY), Q.where('entity_id', draftId)).fetch();
  return rows[0] ?? null;
}

/**
 * Bản ghi outbox chờ gửi của một nháp (một dòng cho mỗi nháp): có rồi thì thay thao tác và nội dung, đặt lại chờ gửi; chưa có
 * thì tạo. Trả thao tác để gộp vào batch của người gọi.
 */
export function prepareDraftOutbox(
  db: Database,
  existing: Outbox | null,
  userId: string,
  draftId: string,
  op: Exclude<DraftSyncOp, 'clear'>,
  payload: DraftUpsertPayload | DraftDeletePayload,
): Model {
  const operation = op === 'delete' ? 'delete' : 'update';
  if (existing) {
    return existing.prepareUpdate((o) => {
      o.operation = operation;
      o.payload = payload as unknown as Record<string, unknown>;
      o.status = 'pending';
      o.errorMessage = null;
    });
  }
  return db.get<Outbox>('outbox').prepareCreate((o) => {
    o.userId = userId;
    o.entityTable = DRAFT_ENTITY;
    o.entityId = draftId;
    o.operation = operation;
    o.payload = payload as unknown as Record<string, unknown>;
    o.status = 'pending';
    o.retryCount = 0;
  });
}

/** `DraftSyncState` trên bảng outbox và bản đã xác nhận trong localStorage. */
export function createWatermelonDraftSyncState(getDatabase: () => Promise<Database>): DraftSyncState {
  return {
    async update(userId, draftId, decide) {
      const db = await getDatabase();
      await db.write(async () => {
        const row = await findDraftOutbox(db, userId, draftId);
        const action = decide(row ? { op: row.operation === 'delete' ? 'delete' : 'upsert', payload: row.payload as never, status: row.status } : null);
        if (!row || action.kind === 'keep') return;
        if (action.kind === 'remove') {
          await row.destroyPermanently();
          return;
        }
        await row.update((o) => {
          if (action.kind === 'reject') {
            o.status = 'rejected';
            o.errorMessage = action.code;
          } else {
            o.payload = { ...o.payload, baseUpdatedAt: action.baseUpdatedAt };
          }
        });
      });
    },
    async takeOverSubmitted(userId, draftId, decide) {
      const db = await getDatabase();
      await db.write(async () => {
        const row = await findDraftRow(db, userId, draftId);
        const plan = decide(row ? toDraft(row) : null);
        if (!row || plan.kind === 'none') return;
        const pending = await findAllDraftOutbox(db, userId, draftId);
        const fork = plan.fork
          ? [prepareDraftRow(db, null, plan.fork), prepareDraftOutbox(db, null, userId, plan.fork.draftId, 'upsert', upsertPayload(plan.fork, null))]
          : [];
        await db.batch(prepareDraftRow(db, row, plan.snapshot), ...pending.map((o) => o.prepareDestroyPermanently()), ...fork);
      });
    },
    async setAck(userId, draftId, ack) {
      await updateDraftAcks(await getDatabase(), userId, { [draftId]: ack });
    },
  };
}
