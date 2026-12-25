import { DRAFT_COPY_KEPT } from './draftSync';
import type { SyncRecordKind } from './syncPushTypes';

/** Một bản ghi outbox server từ chối hẳn (`rejected`, không `retryable`), giữ lại để báo người học. */
export interface SyncRejection {
  /** Id bản ghi push: mỗi bản ghi chỉ báo một lần. */
  recordId: string;
  kind: SyncRecordKind;
  code: string;
}

/**
 * Thông báo bị từ chối lưu trên máy theo người học. Ghi trước khi tính năng xóa bản ghi khỏi outbox; chỉ bỏ khi người học đã
 * thấy thông báo (BR-13: không mất kết quả mà không báo). Tắt app trước khi kịp xem thì lần mở sau vẫn báo.
 */
export interface SyncRejectionStore {
  add(userId: string, rejection: SyncRejection): Promise<void>;
  list(userId: string): Promise<SyncRejection[]>;
  /** Bỏ các thông báo đã hiện (theo `recordId`); thông báo mới đến sau vẫn giữ. */
  dismiss(userId: string, recordIds: readonly string[]): Promise<void>;
}

export const EXPIRED_CODE = 'OFFLINE_SESSION_EXPIRED';

/** Số bài cần báo theo nhóm câu chữ: quá hạn nộp (K36), bị từ chối vì lý do khác, báo lỗi ứng dụng không gửi được. */
export interface RejectionSummary {
  expired: number;
  invalid: number;
  reports: number;
  /** Nháp Writing bị pull đổi; bản trên máy đã giữ thành nháp riêng. */
  draftCopies: number;
  /** Nháp Writing server từ chối lưu (vd. quá số nháp); nháp vẫn ở máy. */
  draftsHeld: number;
}

export function summarizeRejections(list: readonly SyncRejection[]): RejectionSummary {
  const out: RejectionSummary = { expired: 0, invalid: 0, reports: 0, draftCopies: 0, draftsHeld: 0 };
  for (const r of list) {
    if (r.kind === 'app_report') out.reports += 1;
    else if (r.kind === 'writing_draft' || r.kind === 'writing_draft_delete') {
      if (r.code === DRAFT_COPY_KEPT) out.draftCopies += 1;
      else if (r.kind === 'writing_draft') out.draftsHeld += 1;
    }
    else if (r.code === EXPIRED_CODE) out.expired += 1;
    else out.invalid += 1;
  }
  return out;
}
