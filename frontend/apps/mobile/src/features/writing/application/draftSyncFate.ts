import { countWords } from '@pela/domain';
import type { IdGeneratorPort } from '../../../core/application/idGenerator';
import type { OutboxFate } from '../../../core/application/outboxFate';
import {
  DRAFT_ALREADY_SUBMITTED,
  draftHash,
  sameDraftContent,
  type DraftAck,
  type DraftDeletePayload,
  type DraftUpsertPayload,
} from '../../sync/application/draftSync';
import type { DraftSyncOp, WritingDraft } from './drafts';

/** Dòng outbox hiện tại của một nháp. */
export interface DraftOutboxRow {
  op: Exclude<DraftSyncOp, 'clear'>;
  payload: DraftUpsertPayload | DraftDeletePayload;
  status: 'pending' | 'failed' | 'rejected' | string;
}

/** Việc làm với dòng outbox, quyết định trên đúng dòng đang có (đọc và ghi trong cùng một lần ghi DB). */
export type DraftOutboxAction = { kind: 'keep' } | { kind: 'remove' } | { kind: 'reject'; code: string } | { kind: 'rebase'; baseUpdatedAt: string };

/**
 * Nháp hóa ra đã nộp: `snapshot` thay dòng nháp (bản chụp `submitted`, GAP-10) và mọi dòng outbox của nháp bị bỏ; `fork` (nếu
 * có) là nháp mới giữ phần người học sửa sau lần gửi, ghi kèm lệnh lưu lên server. `none`: không đụng gì.
 */
export type SubmittedDraftPlan = { kind: 'none' } | { kind: 'submitted'; snapshot: WritingDraft; fork: WritingDraft | null };

export interface DraftSyncState {
  update(userId: string, draftId: string, decide: (row: DraftOutboxRow | null) => DraftOutboxAction): Promise<void>;
  setAck(userId: string, draftId: string, ack: DraftAck | null): Promise<void>;
  /** Đọc nháp trên máy và ghi theo `decide` trong cùng một lần ghi DB. */
  takeOverSubmitted(userId: string, draftId: string, decide: (draft: WritingDraft | null) => SubmittedDraftPlan): Promise<void>;
}

/** Phụ thuộc khi nháp hóa ra đã nộp: id và thời điểm cho nháp tách ra, và chữ đã nộp trên server. */
export interface DraftSyncDeps {
  ids: IdGeneratorPort;
  now: () => Date;
  /** `submittedText` của bài nộp (`GET /practice/writing/submissions/{id}`); lỗi hoặc không có thì null. */
  submittedText: (userId: string, submissionId: string) => Promise<string | null>;
}

export type SentDraft = { op: 'upsert'; payload: DraftUpsertPayload } | { op: 'delete'; payload: DraftDeletePayload };

/**
 * Lưu nháp bị từ chối vì id đã là bài nộp: lần nộp đã tới server nhưng app không nhận được phản hồi, nên vẫn giữ nháp và gửi
 * lệnh lưu. Coi như đã nộp: nháp thành bản chụp `submitted` với chữ đã nộp. Chữ trên máy khác chữ đã nộp (người học sửa tiếp
 * sau lần nộp, không tính khoảng trắng đầu cuối), hoặc không đọc được chữ đã nộp: chữ trên máy thành nháp mới (id mới,
 * `submissionId` = id mới), không mất chữ.
 */
export function planSubmittedDraft(draft: WritingDraft | null, submittedText: string | null, deps: Pick<DraftSyncDeps, 'ids' | 'now'>): SubmittedDraftPlan {
  if (!draft || draft.status === 'submitted') return { kind: 'none' };
  const at = deps.now().toISOString();
  // Server cắt khoảng trắng đầu cuối khi nhận bài (bàn phím gợi ý từ hay để lại dấu cách, xuống dòng ở cuối): so sau khi cắt.
  if (submittedText !== null && submittedText.trim() === draft.text.trim()) {
    return { kind: 'submitted', snapshot: { ...draft, status: 'submitted', updatedAt: at }, fork: null };
  }
  const text = submittedText ?? draft.text;
  const snapshot: WritingDraft = { ...draft, text, wordCount: countWords(text), status: 'submitted', updatedAt: at };
  const id = deps.ids.newId();
  const fork: WritingDraft = { ...draft, draftId: id, submissionId: id, status: 'editing', createdAt: at, updatedAt: at };
  return { kind: 'submitted', snapshot, fork };
}

const stillSent = (row: DraftOutboxRow | null, sent: SentDraft) =>
  !!row && row.op === sent.op && (sent.op === 'delete' || sameDraftContent(row.payload as DraftUpsertPayload, sent.payload));

/**
 * Kết quả của một bản ghi nháp sau `POST /sync/push` (UC-14, K31):
 * - Ghi xong (`accepted`, `duplicate`, `conflict`): nhớ bản server đã xác nhận; bỏ dòng outbox nếu người học chưa sửa thêm,
 *   sửa thêm rồi thì giữ để gửi tiếp với `baseUpdatedAt` mới. `conflict`: bản trên máy đã thắng, bản cũ của server nằm ở
 *   `sync_conflict` 30 ngày.
 * - Lưu vào id đã là bài nộp (`DRAFT_ALREADY_SUBMITTED`): coi nháp là đã nộp (`planSubmittedDraft`), không báo lỗi.
 * - Bị từ chối hẳn (vd. `DRAFT_LIMIT_REACHED`): nháp trên máy giữ nguyên, dòng outbox ghi mã lỗi và ngừng gửi; lần sửa sau gửi lại.
 * - Lệnh xóa xong hoặc bị từ chối (nháp không còn, không phải của mình): bỏ dòng, bỏ bản đã xác nhận.
 * - Lỗi tạm: giữ nguyên để gửi lại.
 */
export async function applyDraftSyncFate(state: DraftSyncState, deps: DraftSyncDeps, userId: string, sent: SentDraft, fate: OutboxFate): Promise<void> {
  if (fate.kind === 'retry' || fate.kind === 'unanswered') return;
  const { draftId } = sent.payload;
  if (sent.op === 'delete') {
    await state.update(userId, draftId, (row) => (stillSent(row, sent) ? { kind: 'remove' } : { kind: 'keep' }));
    await state.setAck(userId, draftId, null);
    return;
  }
  if (fate.kind === 'drop' && fate.code === DRAFT_ALREADY_SUBMITTED) {
    const submitted = await deps.submittedText(userId, draftId).catch(() => null);
    await state.takeOverSubmitted(userId, draftId, (draft) => planSubmittedDraft(draft, submitted, deps));
    // Nháp không còn hoặc đã là bản chụp: lệnh lưu vừa gửi (nếu vẫn còn) không bao giờ được nhận, bỏ đi.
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
