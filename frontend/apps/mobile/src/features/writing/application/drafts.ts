import { countWords } from '@pela/domain';
import type { IdGeneratorPort } from '../../../core/application/idGenerator';
import type { WritingPromptChoice, WritingSubmission } from './types';

/**
 * Bài nháp Writing (UC-10 bước 2, Writing.Draft.Save). Lưu trên máy (bảng `writing_draft`), kể cả offline, và đồng bộ lên
 * server qua outbox (`writing_draft`, `writing_draft_delete`, UC-14): mỗi lần lưu ghi nháp và bản ghi outbox cùng lúc.
 *
 * - `submissionId` = `draftId` (openapi: nộp nháp với `submissionId = draftId`; GAP-142), giữ nguyên: nộp lại sau 429 dùng đúng
 *   id này (gửi lại cùng id an toàn), server đổi chính dòng nháp thành bài nộp. Nháp tạo trước GAP-142 có `submissionId` riêng.
 * - `status`: `editing` = đang viết; `quotaHeld` = đã nộp nhưng hết lượt chấm (BR-29), nộp lại ngày sau;
 *   `submitted` = bản chụp của bài đã nộp (202), ẩn khỏi danh sách nháp, giữ tới khi biết kết quả chấm để bài chấm hỏng
 *   được tạo lại thành nháp (GAP-10). Lịch sử không trả `questionId`/`ragCacheId` nên không dựng lại đề từ server được.
 */
export interface WritingDraft {
  draftId: string;
  userId: string;
  submissionId: string;
  /** Đề đã chọn; `null` = viết tự do. */
  prompt: WritingPromptChoice | null;
  topic: string | null;
  /** Tiêu đề của bài viết tự do (không bắt buộc, tối đa TITLE_MAX ký tự); đề có sẵn/AI thì null. */
  title: string | null;
  text: string;
  wordCount: number;
  status: 'editing' | 'quotaHeld' | 'submitted';
  createdAt: string;
  updatedAt: string;
}

/**
 * Việc đồng bộ đi kèm một lần lưu: `upsert` = gửi nội dung nháp lên server; `delete` = xóa nháp trên server (bỏ nháp, hoặc
 * đã nộp nháp tạo trước GAP-142, id bài nộp khác id nháp); `clear` = bỏ mọi bản ghi outbox của nháp, không gửi gì (đã nộp với
 * `submissionId = draftId`: server đã tự đổi dòng nháp thành bài nộp, lệnh lưu/xóa nháp sẽ bị `DRAFT_ALREADY_SUBMITTED`).
 */
export type DraftSyncOp = 'upsert' | 'delete' | 'clear';

/** Cổng ra lưu nháp. Bản hiện tại: WatermelonDB trên máy, ghi nháp và outbox trong cùng một batch. */
export interface WritingDraftStore {
  /** Nháp của người dùng (không gồm bản chụp `submitted`), mới sửa nhất trước. */
  list(userId: string): Promise<WritingDraft[]>;
  /** Bản ghi theo id bài nộp (kể cả bản chụp `submitted`). */
  findBySubmission(userId: string, submissionId: string): Promise<WritingDraft | null>;
  get(userId: string, draftId: string): Promise<WritingDraft | null>;
  save(draft: WritingDraft, sync: DraftSyncOp): Promise<void>;
  /** Bỏ nháp trên máy và ghi bản ghi xóa nháp trên server. */
  remove(userId: string, draftId: string): Promise<void>;
  /**
   * Bài chấm hỏng: trong cùng một lần ghi, tìm bản chụp `submitted` theo id bài nộp, ghi nháp `restore(bản chụp)` kèm lệnh lưu
   * lên server và bỏ bản chụp. Không còn bản chụp (đã khôi phục ở màn khác) thì không làm gì, trả null.
   */
  restoreSnapshot(userId: string, submissionId: string, restore: (snapshot: WritingDraft) => WritingDraft): Promise<WritingDraft | null>;
  /** Bỏ bản chụp bài đã nộp (chỉ có trên máy, không có gì phải đồng bộ). */
  removeSnapshot(userId: string, draftId: string): Promise<void>;
  /**
   * Bỏ nháp chỉ trên máy cùng mọi bản ghi outbox của nó, không gửi lệnh xóa: server đã xóa nháp này (409 `DRAFT_DELETED`),
   * gửi lưu hay xóa nữa đều làm nháp xuất hiện lại hoặc bị từ chối.
   */
  forget(userId: string, draftId: string): Promise<void>;
}

export interface WritingDraftUseCases {
  listDrafts(userId: string): Promise<WritingDraft[]>;
  getDraft(userId: string, draftId: string): Promise<WritingDraft | null>;
  /** Nháp mới (chưa lưu) cho một đề hoặc viết tự do; có sẵn `submissionId` dùng khi nộp. */
  newDraft(userId: string, prompt: WritingPromptChoice | null, topic: string | null): WritingDraft;
  /** Lưu chữ hiện tại (và `draft.title`); đếm từ bằng quy tắc chung với server (@pela/domain). */
  saveDraft(draft: WritingDraft, text: string): Promise<WritingDraft>;
  /** Hết lượt chấm (429): giữ nháp với cùng `submissionId` để nộp lại ngày sau (BR-29). */
  holdForQuota(draft: WritingDraft, text: string): Promise<WritingDraft>;
  /**
   * Bỏ nháp: xóa trên máy và ghi `writing_draft_delete` vào outbox (chạy được offline, đồng bộ như bản ghi khác). Bản chụp
   * của bài đã nộp (`submitted`, đang chấm) không bỏ được: trả false, không đụng gì.
   */
  discardDraft(userId: string, draftId: string): Promise<boolean>;
  /**
   * "Xóa tất cả nháp" ở 39 Writing Hub (GAP-141): bỏ lần lượt từng nháp như `discardDraft` (mỗi nháp một
   * `writing_draft_delete` trong outbox). Trả số nháp đã bỏ; lỗi ở một nháp thì dừng và ném, các nháp đã bỏ vẫn bỏ.
   */
  discardDrafts(userId: string, draftIds: readonly string[]): Promise<number>;
  /**
   * Nộp gặp 409 `DRAFT_DELETED` (API-91): nháp đã bị xóa ở máy khác. Bỏ bản trên máy, không lưu lại và không đồng bộ, để
   * nháp đó không xuất hiện lại.
   */
  forgetDeletedDraft(userId: string, draftId: string): Promise<void>;
  /**
   * "Lưu thành bản nháp mới" sau `DRAFT_DELETED`: nháp mới id mới (`submissionId` = `draftId`) với chữ đang có, giữ đề, chủ
   * đề và tiêu đề; lưu và đồng bộ như một lần lưu nháp. Trả nháp mới.
   */
  saveAsNewDraft(draft: WritingDraft, text: string): Promise<WritingDraft>;
  /** Nộp thành công (202): giữ bản chụp ẩn tới khi biết kết quả chấm (GAP-10). */
  markSubmitted(draft: WritingDraft, text: string): Promise<WritingDraft>;
  /**
   * Biết trạng thái chấm của bài đã nộp: `graded` thì bỏ bản chụp; `failed` thì tạo lại nháp với nội dung đã nộp và
   * id mới (`draftId` = `submissionId`, id cũ server đã ghi nhận là hỏng), giữ đề và tiêu đề; bản chụp cũ chỉ bỏ trên máy.
   * Trả nháp vừa tạo lại, còn lại null.
   */
  settleSubmitted(userId: string, submissionId: string, status: SubmissionStatus): Promise<WritingDraft | null>;
}

type SubmissionStatus = WritingSubmission['status'];

/**
 * Đối chiếu bản chụp với trạng thái bài trong lịch sử (Hub, Lịch sử): người học có thể đã rời màn Đang chấm.
 * Trả số nháp được tạo lại; lỗi từng bài bỏ qua (lần mở sau đối chiếu lại).
 */
export async function settleSubmittedDrafts(
  drafts: Pick<WritingDraftUseCases, 'settleSubmitted'>,
  userId: string,
  items: readonly { submissionId: string; status: SubmissionStatus }[],
): Promise<number> {
  let restored = 0;
  for (const x of items) {
    if (x.status !== 'graded' && x.status !== 'failed') continue;
    if (await drafts.settleSubmitted(userId, x.submissionId, x.status).catch(() => null)) restored += 1;
  }
  return restored;
}

/**
 * Nút "Bỏ nháp" ở 40 Soạn bài (GAP-141): chỉ khi nháp đã lưu trên máy, chưa nộp và không đang nộp. Bài đã nộp hoặc đang chấm
 * (`submitted`) thì ẩn.
 */
export function canDiscardDraft(input: { saved: boolean; status: WritingDraft['status'] | null; submitting: boolean; submitted: boolean }): boolean {
  return input.saved && input.status !== null && input.status !== 'submitted' && !input.submitting && !input.submitted;
}

/**
 * Có lưu nháp không (lưu tay, tự lưu khi rời màn hay khi app vào nền): cần có chữ; không lưu sau khi đã nộp, và không lưu
 * nháp đang bỏ hoặc vừa bỏ (GAP-141), kẻo tự lưu ghi lại đúng nháp người học vừa xóa.
 */
export function shouldSaveDraft(input: { text: string; submitted: boolean; discarded: boolean; deleted?: boolean }): boolean {
  return input.text.trim().length > 0 && !input.submitted && !input.discarded && !input.deleted;
}

/**
 * Nháp đã bị xóa ở máy khác (409 `DRAFT_DELETED`, API-91): khóa nút Nộp, không tự lưu, không bỏ nháp; chỉ còn "Lưu thành
 * bản nháp mới" hoặc "Quay về danh sách nháp".
 */
export function isDraftDeleted(error: { kind: string } | null): boolean {
  return error?.kind === 'draftDeleted';
}

/**
 * Rời màn sau `DRAFT_DELETED` khi còn chữ: bản trên máy đã bị bỏ, chữ chỉ còn trên màn, nên hỏi trước khi bỏ bài (GAP-146),
 * cho mọi cách rời màn (Back, vuốt về, "Quay về danh sách nháp").
 */
export function leaveDeletedNeedsConfirm(input: { deleted: boolean; text: string }): boolean {
  return input.deleted && input.text.trim().length > 0;
}

/** Tình trạng màn Soạn bài lúc app vào nền, để quyết định có tự lưu nháp đã bị xóa thành nháp mới không (GAP-146). */
export interface DeletedDraftAutoSaveInput {
  /** Id nháp đã bị xóa ở máy khác. */
  draftId: string;
  deleted: boolean;
  text: string;
  /** Người học đã chọn "Bỏ bài". */
  abandoned: boolean;
}

/**
 * 409 `DRAFT_DELETED` về khi app đã ở nền (bấm Nộp rồi Home ngay, GAP-146): sự kiện vào nền đã qua lúc nháp chưa bị xóa,
 * nên phải tự lưu thành nháp mới ngay khi nhận 409. App đang mở thì không tự lưu: khung cảnh báo có nút cho người học chọn.
 */
export function autoSaveWhenDeleted(input: { deleted: boolean; appActive: boolean }): boolean {
  return input.deleted && !input.appActive;
}

/** Chốt "đã lưu thành nháp mới" cho nháp bị xóa ở máy khác (GAP-146), dùng chung cho nút và cho tự lưu khi vào nền. */
export interface DeletedDraftSaveOnce {
  /** Nút "Lưu thành bản nháp mới". */
  manual(draftId: string, save: () => Promise<boolean>): Promise<boolean>;
  /**
   * App vào nền (hoặc 409 về khi app đã ở nền) mà còn chữ: tự làm như nút, để hệ thống tắt app lúc này cũng không mất bài.
   * Không còn chữ, đã bỏ bài hoặc nháp chưa bị xóa thì không lưu.
   */
  auto(input: DeletedDraftAutoSaveInput, save: () => Promise<boolean>): Promise<boolean>;
}

/**
 * Mỗi nháp bị xóa chỉ được lưu thành nháp mới một lần, dù qua nút hay tự lưu, kể cả khi lần lưu trước chưa xong: không ra
 * hai nháp mới. Lưu lỗi thì mở chốt để lần sau thử lại. Trả `true` khi lần gọi này đã lưu được nháp mới.
 */
export function createDeletedDraftSaveOnce(): DeletedDraftSaveOnce {
  const handled = new Set<string>();
  const run = async (draftId: string, save: () => Promise<boolean>) => {
    if (handled.has(draftId)) return false;
    handled.add(draftId);
    const ok = await save().catch(() => false);
    if (!ok) handled.delete(draftId);
    return ok;
  };
  return {
    manual: run,
    auto: (input, save) => (!input.deleted || input.abandoned || input.text.trim().length === 0 ? Promise.resolve(false) : run(input.draftId, save)),
  };
}

/**
 * Hộp xác nhận bỏ nháp (GAP-141) thêm câu "đang chờ lượt chấm và sẽ không được chấm nữa" khi trong số nháp sắp bỏ có nháp giữ
 * vì hết lượt (`quotaHeld`, BR-29): bỏ đi thì bài không còn được nộp lại để chấm.
 */
export function discardWarnsQuotaHeld(drafts: readonly Pick<WritingDraft, 'status'>[]): boolean {
  return drafts.some((d) => d.status === 'quotaHeld');
}

export function createWritingDraftUseCases(store: WritingDraftStore, ids: IdGeneratorPort, now: () => Date): WritingDraftUseCases {
  const write = async (draft: WritingDraft, text: string, status: WritingDraft['status']) => {
    const next: WritingDraft = { ...draft, text, wordCount: countWords(text), status, updatedAt: now().toISOString() };
    const sync: DraftSyncOp = status !== 'submitted' ? 'upsert' : draft.submissionId === draft.draftId ? 'clear' : 'delete';
    await store.save(next, sync);
    return next;
  };
  const discard = async (userId: string, draftId: string): Promise<boolean> => {
    const current = await store.get(userId, draftId);
    if (current?.status === 'submitted') return false;
    await store.remove(userId, draftId);
    return true;
  };
  return {
    listDrafts: (userId) => store.list(userId),
    getDraft: (userId, draftId) => store.get(userId, draftId),
    newDraft(userId, prompt, topic) {
      const at = now().toISOString();
      const id = ids.newId();
      return {
        draftId: id,
        userId,
        submissionId: id,
        prompt,
        topic,
        title: null,
        text: '',
        wordCount: 0,
        status: 'editing',
        createdAt: at,
        updatedAt: at,
      };
    },
    // Nháp đã giữ vì hết lượt mà người học sửa tiếp thì vẫn là nháp chờ nộp lại; giữ trạng thái cũ.
    saveDraft: (draft, text) => write(draft, text, draft.status),
    holdForQuota: (draft, text) => write(draft, text, 'quotaHeld'),
    discardDraft: discard,
    async discardDrafts(userId, draftIds) {
      let done = 0;
      for (const id of draftIds) if (await discard(userId, id)) done += 1;
      return done;
    },
    forgetDeletedDraft: (userId, draftId) => store.forget(userId, draftId),
    async saveAsNewDraft(draft, text) {
      const at = now().toISOString();
      const id = ids.newId();
      const fresh: WritingDraft = { ...draft, draftId: id, submissionId: id, status: 'editing', createdAt: at, updatedAt: at };
      return write(fresh, text, 'editing');
    },
    markSubmitted: (draft, text) => write(draft, text, 'submitted'),
    async settleSubmitted(userId, submissionId, status) {
      if (status !== 'graded' && status !== 'failed') return null;
      const snapshot = await store.findBySubmission(userId, submissionId);
      if (!snapshot || snapshot.status !== 'submitted') return null;
      if (status === 'graded') {
        await store.removeSnapshot(userId, snapshot.draftId);
        return null;
      }
      // Id cũ đã là bài `failed` trên server (lưu nháp vào đó bị từ chối, nộp lại chỉ trả trạng thái cũ): tạo nháp mới id mới.
      const id = ids.newId();
      const at = now().toISOString();
      return store.restoreSnapshot(userId, submissionId, (s) => ({ ...s, draftId: id, submissionId: id, status: 'editing', createdAt: at, updatedAt: at }));
    },
  };
}
