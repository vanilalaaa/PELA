import type { WritingVocabSuggestion } from './types';
import type { WritingUseCases } from './writingUseCases';

export type VocabAction = 'add' | 'dismiss';
type SuggestionStatus = WritingVocabSuggestion['status'];

export type VocabActionOutcome =
  /** Server nhận: trạng thái mới của từ gợi ý. */
  | { kind: 'done'; status: SuggestionStatus }
  /** 409: từ đã được thêm hoặc bỏ qua trước đó (vd. ở máy khác); hiện theo trạng thái của server. */
  | { kind: 'conflict'; status: Extract<SuggestionStatus, 'added' | 'dismissed'> }
  /** 404: từ gợi ý không còn. */
  | { kind: 'notFound' }
  | { kind: 'failed'; offline: boolean };

interface ErrorLike {
  status?: unknown;
  code?: unknown;
}

/**
 * Thêm từ đáng học vào ôn tập (Writing.ReviewIntegration.AddWord, BR-30) hoặc bỏ qua (Bảng 6.8; DTO tạm API-5).
 * Không đoán trạng thái: chỉ đổi theo phản hồi của server.
 */
export async function runVocabAction(
  writing: Pick<WritingUseCases, 'addVocabSuggestion' | 'dismissVocabSuggestion'>,
  action: VocabAction,
  suggestionId: string,
): Promise<VocabActionOutcome> {
  try {
    const r = action === 'add' ? await writing.addVocabSuggestion(suggestionId) : await writing.dismissVocabSuggestion(suggestionId);
    return { kind: 'done', status: r.status };
  } catch (e) {
    const err = (e ?? {}) as ErrorLike;
    if (err.code === 'SUGGESTION_ALREADY_ADDED') return { kind: 'conflict', status: 'added' };
    if (err.code === 'SUGGESTION_DISMISSED') return { kind: 'conflict', status: 'dismissed' };
    if (err.status === 404) return { kind: 'notFound' };
    return { kind: 'failed', offline: err.status === 0 };
  }
}
