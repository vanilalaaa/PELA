import { countWords } from '@pela/domain';
import type { IdGeneratorPort } from '../../../core/application/idGenerator';
import type { WritingPromptChoice, WritingSubmission } from './types';

/**
 * Bài nháp Writing (UC-10 bước 2, Writing.Draft.Save). Release 1.0 chỉ lưu trên máy (bảng `writing_draft`), kể cả offline;
 * port giữ được khi sau này có nháp trên server (Bảng 6.8, API-4).
 *
 * - `submissionId` sinh khi tạo nháp và giữ nguyên: nộp lại sau 429 dùng đúng id này (openapi: gửi lại cùng id an toàn).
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

/** Cổng ra lưu nháp. Bản hiện tại: WatermelonDB trên máy. */
export interface WritingDraftStore {
  /** Nháp của người dùng (không gồm bản chụp `submitted`), mới sửa nhất trước. */
  list(userId: string): Promise<WritingDraft[]>;
  /** Bản ghi theo id bài nộp (kể cả bản chụp `submitted`). */
  findBySubmission(userId: string, submissionId: string): Promise<WritingDraft | null>;
  get(userId: string, draftId: string): Promise<WritingDraft | null>;
  save(draft: WritingDraft): Promise<void>;
  remove(userId: string, draftId: string): Promise<void>;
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
  /** Bỏ nháp. */
  discardDraft(userId: string, draftId: string): Promise<void>;
  /** Nộp thành công (202): giữ bản chụp ẩn tới khi biết kết quả chấm (GAP-10). */
  markSubmitted(draft: WritingDraft, text: string): Promise<WritingDraft>;
  /**
   * Biết trạng thái chấm của bài đã nộp: `graded` thì bỏ bản chụp; `failed` thì tạo lại nháp với nội dung đã nộp và
   * `submissionId` mới (id cũ server đã ghi nhận là hỏng). Trả nháp vừa tạo lại, còn lại null.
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

export function createWritingDraftUseCases(store: WritingDraftStore, ids: IdGeneratorPort, now: () => Date): WritingDraftUseCases {
  const write = async (draft: WritingDraft, text: string, status: WritingDraft['status']) => {
    const next: WritingDraft = { ...draft, text, wordCount: countWords(text), status, updatedAt: now().toISOString() };
    await store.save(next);
    return next;
  };
  return {
    listDrafts: (userId) => store.list(userId),
    getDraft: (userId, draftId) => store.get(userId, draftId),
    newDraft(userId, prompt, topic) {
      const at = now().toISOString();
      return {
        draftId: ids.newId(),
        userId,
        submissionId: ids.newId(),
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
    discardDraft: (userId, draftId) => store.remove(userId, draftId),
    markSubmitted: (draft, text) => write(draft, text, 'submitted'),
    async settleSubmitted(userId, submissionId, status) {
      if (status !== 'graded' && status !== 'failed') return null;
      const snapshot = await store.findBySubmission(userId, submissionId);
      if (!snapshot || snapshot.status !== 'submitted') return null;
      if (status === 'graded') {
        await store.remove(userId, snapshot.draftId);
        return null;
      }
      const restored: WritingDraft = { ...snapshot, submissionId: ids.newId(), status: 'editing', updatedAt: now().toISOString() };
      await store.save(restored);
      return restored;
    },
  };
}
