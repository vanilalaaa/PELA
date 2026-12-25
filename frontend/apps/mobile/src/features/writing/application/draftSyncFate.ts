import type { OutboxFate } from '../../../core/application/outboxFate';
import { draftHash, sameDraftContent, type DraftAck, type DraftDeletePayload, type DraftUpsertPayload } from '../../sync/application/draftSync';
import type { DraftSyncOp } from './drafts';

/** Dòng outbox hiện tại của một nháp. */
export interface DraftOutboxRow {
  op: Exclude<DraftSyncOp, 'clear'>;
  payload: DraftUpsertPayload | DraftDeletePayload;
  status: 'pending' | 'failed' | 'rejected' | string;
}

/** Việc làm với dòng outbox, quyết định trên đúng dòng đang có (đọc và ghi trong cùng một lần ghi DB). */
export type DraftOutboxAction = { kind: 'keep' } | { kind: 'remove' } | { kind: 'reject'; code: string } | { kind: 'rebase'; baseUpdatedAt: string };

export interface DraftSyncState {
  update(userId: string, draftId: string, decide: (row: DraftOutboxRow | null) => DraftOutboxAction): Promise<void>;
  setAck(userId: string, draftId: string, ack: DraftAck | null): Promise<void>;
}

export type SentDraft = { op: 'upsert'; payload: DraftUpsertPayload } | { op: 'delete'; payload: DraftDeletePayload };

const stillSent = (row: DraftOutboxRow | null, sent: SentDraft) =>
  !!row && row.op === sent.op && (sent.op === 'delete' || sameDraftContent(row.payload as DraftUpsertPayload, sent.payload));

/**
 * Kết quả của một bản ghi nháp sau `POST /sync/push` (UC-14, K31):
 * - Ghi xong (`accepted`, `duplicate`, `conflict`): nhớ bản server đã xác nhận; bỏ dòng outbox nếu người học chưa sửa thêm,
 *   sửa thêm rồi thì giữ để gửi tiếp với `baseUpdatedAt` mới. `conflict`: bản trên máy đã thắng, bản cũ của server nằm ở
 *   `sync_conflict` 30 ngày.
 * - Bị từ chối hẳn (vd. `DRAFT_LIMIT_REACHED`): nháp trên máy giữ nguyên, dòng outbox ghi mã lỗi và ngừng gửi; lần sửa sau gửi lại.
 * - Lệnh xóa xong hoặc bị từ chối (nháp không còn, không phải của mình): bỏ dòng, bỏ bản đã xác nhận.
 * - Lỗi tạm: giữ nguyên để gửi lại.
 */
export async function applyDraftSyncFate(state: DraftSyncState, userId: string, sent: SentDraft, fate: OutboxFate): Promise<void> {
  if (fate.kind === 'retry' || fate.kind === 'unanswered') return;
  const { draftId } = sent.payload;
  if (sent.op === 'delete') {
    await state.update(userId, draftId, (row) => (stillSent(row, sent) ? { kind: 'remove' } : { kind: 'keep' }));
    await state.setAck(userId, draftId, null);
    return;
  }
  if (fate.kind === 'drop') {
    await state.update(userId, draftId, (row) => (stillSent(row, sent) ? { kind: 'reject', code: fate.code } : { kind: 'keep' }));
    return;
  }
  const updatedAt = fate.outcome?.updatedAt;
  if (updatedAt) await state.setAck(userId, draftId, { updatedAt, hash: draftHash(sent.payload.title, sent.payload.text) });
  await state.update(userId, draftId, (row) => {
    if (stillSent(row, sent)) return { kind: 'remove' };
    if (row?.op === 'upsert' && updatedAt) return { kind: 'rebase', baseUpdatedAt: updatedAt };
    return { kind: 'keep' };
  });
}
