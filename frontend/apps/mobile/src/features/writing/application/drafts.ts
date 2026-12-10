import { countWords } from '@pela/domain';
import type { IdGeneratorPort } from '../../../core/application/idGenerator';
import type { WritingPromptChoice } from './types';

/**
 * Bài nháp Writing (UC-10 bước 2, Writing.Draft.Save). Release 1.0 chỉ lưu trên máy (bảng `writing_draft`), kể cả offline;
 * port giữ được khi sau này có nháp trên server (Bảng 6.8, API-4).
 *
 * - `submissionId` sinh khi tạo nháp và giữ nguyên: nộp lại sau 429 dùng đúng id này (openapi: gửi lại cùng id an toàn).
 * - `status`: `editing` = đang viết; `quotaHeld` = đã nộp nhưng hết lượt chấm (BR-29), nộp lại ngày sau.
 */
export interface WritingDraft {
  draftId: string;
  userId: string;
  submissionId: string;
  /** Đề đã chọn; `null` = viết tự do. */
  prompt: WritingPromptChoice | null;
  topic: string | null;
  text: string;
  wordCount: number;
  status: 'editing' | 'quotaHeld';
  createdAt: string;
  updatedAt: string;
}

/** Cổng ra lưu nháp. Bản hiện tại: WatermelonDB trên máy. */
export interface WritingDraftStore {
  /** Nháp của người dùng, mới sửa nhất trước. */
  list(userId: string): Promise<WritingDraft[]>;
  get(userId: string, draftId: string): Promise<WritingDraft | null>;
  save(draft: WritingDraft): Promise<void>;
  remove(userId: string, draftId: string): Promise<void>;
}

export interface WritingDraftUseCases {
  listDrafts(userId: string): Promise<WritingDraft[]>;
  getDraft(userId: string, draftId: string): Promise<WritingDraft | null>;
  /** Nháp mới (chưa lưu) cho một đề hoặc viết tự do; có sẵn `submissionId` dùng khi nộp. */
  newDraft(userId: string, prompt: WritingPromptChoice | null, topic: string | null): WritingDraft;
  /** Lưu chữ hiện tại; đếm từ bằng quy tắc chung với server (@pela/domain). */
  saveDraft(draft: WritingDraft, text: string): Promise<WritingDraft>;
  /** Hết lượt chấm (429): giữ nháp với cùng `submissionId` để nộp lại ngày sau (BR-29). */
  holdForQuota(draft: WritingDraft, text: string): Promise<WritingDraft>;
  /** Nộp thành công (202) thì bỏ nháp. */
  discardDraft(userId: string, draftId: string): Promise<void>;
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
  };
}
