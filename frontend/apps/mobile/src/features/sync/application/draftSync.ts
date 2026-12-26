import { fnv1a32 } from '@pela/domain';

/**
 * Đồng bộ nháp Writing (UC-14 E1, K31, ADR 0014).
 * - Push: bản trên máy luôn được ghi lên server; server có bản khác mới hơn thì giữ bản đó ở `sync_conflict` 30 ngày và trả
 *   `conflict` (last-write-wins theo giờ server). Máy gửi `baseUpdatedAt` = `updatedAt` của bản server đã xác nhận gần nhất.
 * - Pull: nháp còn bản ghi chờ gửi không bị ghi đè hay xóa. Nháp có nội dung server chưa từng xác nhận mà bị pull đổi hoặc
 *   xóa thì giữ bản trên máy thành một nháp riêng và báo người học: không bao giờ mất âm thầm nội dung người học viết.
 */

/** Bản server đã xác nhận của một nháp: `updatedAt` server trả và mã băm tiêu đề + nội dung lúc đó. */
export interface DraftAck {
  updatedAt: string;
  hash: number;
}

export const draftHash = (title: string | null | undefined, text: string) => fnv1a32(`${title ?? ''}\u0000${text}`);

/** Mã thông báo: pull thay nội dung nháp, bản trên máy được giữ thành nháp riêng. */
export const DRAFT_COPY_KEPT = 'DRAFT_COPY_KEPT';

export interface LocalDraftState {
  title: string | null;
  text: string;
  /** `submitted` = bản chụp bài đã nộp (GAP-10), chỉ có trên máy. */
  submitted: boolean;
}

export interface DraftPullDecision {
  /** Ghi bản của server (hoặc xóa khi server xóa). */
  apply: boolean;
  /** Trước khi ghi, giữ bản trên máy thành nháp riêng (có bản ghi chờ gửi) và báo người học. */
  keepCopy: boolean;
  /**
   * Nháp chỉ có trên máy, chưa từng gửi (tạo trước khi có đồng bộ nháp): giữ nguyên và ghi bản ghi chờ gửi để lên server,
   * không bị pull xóa.
   */
  adopt?: boolean;
}

/**
 * Quyết định cho một nháp khi pull trả bản mới (`incoming`) hoặc xóa nó (`incoming = null`, cả khi `reset`).
 * `pending` = nháp còn bản ghi outbox chưa có kết quả cuối (chờ gửi, lỗi tạm, bị từ chối).
 */
export function decideDraftPull(input: {
  local: LocalDraftState | null;
  incoming: { title: string | null; text: string } | null;
  ack: DraftAck | null;
  pending: boolean;
}): DraftPullDecision {
  const { local, incoming, ack, pending } = input;
  if (pending) return { apply: false, keepCopy: false };
  if (!local) return { apply: incoming !== null, keepCopy: false };
  if (local.submitted) return { apply: false, keepCopy: false };
  if (!incoming && !ack) return local.text.trim() === '' && !local.title ? { apply: true, keepCopy: false } : { apply: false, keepCopy: false, adopt: true };
  const localHash = draftHash(local.title, local.text);
  if (incoming && draftHash(incoming.title, incoming.text) === localHash) return { apply: true, keepCopy: false };
  // Nội dung trên máy server đã có (bản đã xác nhận): thay bằng bản server không mất gì.
  if (ack && ack.hash === localHash) return { apply: true, keepCopy: false };
  // Nháp rỗng chưa từng gửi thì không có gì để giữ.
  if (local.text.trim() === '' && !local.title) return { apply: true, keepCopy: false };
  return { apply: true, keepCopy: true };
}

/**
 * Mã từ chối của `POST /sync/push` khi id nháp đã là bài nộp (server đổi chính dòng nháp thành bài nộp khi nộp với
 * `submissionId = draftId`). Không phải lỗi của người học: app coi nháp là đã nộp, không báo.
 */
export const DRAFT_ALREADY_SUBMITTED = 'DRAFT_ALREADY_SUBMITTED';

/** Payload outbox của `writing_draft` (đúng `SyncRecordWritingDraft.payload`). */
export interface DraftUpsertPayload {
  draftId: string;
  promptSource: 'bank' | 'ai_generated' | 'freeform';
  promptQuestionId: string | null;
  ragCacheId: string | null;
  title: string | null;
  text: string;
  baseUpdatedAt: string | null;
}

/** Payload outbox của `writing_draft_delete` (đúng `SyncRecordWritingDraftDelete.payload`). */
export interface DraftDeletePayload {
  draftId: string;
  /**
   * `updatedAt` của bản server máy đã xác nhận gần nhất (API-90). Server có bản mới hơn thì vẫn xóa, giữ bản đó ở
   * `sync_conflict` và trả `conflict`. Vắng khi nháp chưa từng đồng bộ: server xóa không so.
   */
  baseUpdatedAt?: string | null;
}

/** Bản ghi gửi đi còn đúng nội dung đang chờ trong outbox (người học không sửa thêm trong lúc gửi). */
export const sameDraftContent = (a: Pick<DraftUpsertPayload, 'title' | 'text'>, b: Pick<DraftUpsertPayload, 'title' | 'text'>) =>
  (a.title ?? null) === (b.title ?? null) && a.text === b.text;
