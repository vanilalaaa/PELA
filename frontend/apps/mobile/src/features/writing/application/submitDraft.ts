import type { WritingDraft, WritingDraftUseCases } from './drafts';
import { toWritingError, type WritingError } from './submitErrors';
import type { WritingSubmitResult } from './types';
import type { WritingUseCases } from './writingUseCases';

export type SubmitDraftOutcome =
  /** 202: bài đã vào hàng chấm; nháp trên máy thành bản chụp ẩn (chấm hỏng thì tạo lại nháp, GAP-10). */
  | { kind: 'submitted'; result: WritingSubmitResult }
  /** 429 (BR-29): bài giữ dạng nháp với cùng `submissionId` để nộp lại khi có lượt mới. */
  | { kind: 'quota'; draft: WritingDraft; dailyLimit: number | null; resetsAt: string | null }
  /** Không nộp được: chữ đã gõ được lưu nháp (nếu có chữ) để không mất bài. */
  | { kind: 'failed'; draft: WritingDraft; error: WritingError };

/**
 * Nộp bài từ màn Soạn bài (UC-10). Chấm cần server và lượt chấm tính theo ngày nên không xếp hàng offline qua outbox:
 * mất mạng thì chặn nộp và giữ nháp trên máy. Điểm, sao, lượt do server quyết (BR-23, BR-29).
 */
export async function submitDraft(
  writing: Pick<WritingUseCases, 'submitForPrompt'>,
  drafts: Pick<WritingDraftUseCases, 'saveDraft' | 'holdForQuota' | 'markSubmitted'>,
  draft: WritingDraft,
  text: string,
  online: boolean,
): Promise<SubmitDraftOutcome> {
  const keep = async (error: WritingError): Promise<SubmitDraftOutcome> => {
    const saved = text.trim() ? await drafts.saveDraft(draft, text).catch(() => draft) : draft;
    return { kind: 'failed', draft: saved, error };
  };
  if (!online) return keep({ kind: 'offline' });

  let result: WritingSubmitResult;
  try {
    result = await writing.submitForPrompt(draft.submissionId, draft.prompt, text, draft.title);
  } catch (e) {
    const error = toWritingError(e);
    if (error.kind === 'quota') {
      const held = await drafts.holdForQuota(draft, text).catch(() => ({ ...draft, text, status: 'quotaHeld' as const }));
      return { kind: 'quota', draft: held, dailyLimit: error.dailyLimit, resetsAt: error.resetsAt };
    }
    return keep(error);
  }
  // Bài đã nhận: lưu bản chụp lỗi cũng không ảnh hưởng bài nộp.
  await drafts.markSubmitted(draft, text).catch(() => undefined);
  return { kind: 'submitted', result };
}
