/**
 * Lỗi khi tải hoặc nộp bài nghe, đổi thành trạng thái để màn hiển thị (mã lỗi theo openapi). Không phụ thuộc lớp HTTP:
 * chỉ đọc `status`, `code` của lỗi đã chuẩn hóa.
 */
export type ListeningError =
  | { kind: 'network' }
  | { kind: 'unknown' }
  /** 404 CLIP_NOT_FOUND: bài đã retire hoặc chưa có audio (API-52). */
  | { kind: 'audioNotReady' }
  /** 409 SESSION_ID_CONFLICT. */
  | { kind: 'conflict' }
  /** 422 ANSWERS_MISMATCH / INVALID_ANSWER / QUESTION_NOT_IN_CLIP: đáp án không khớp bài hiện tại. */
  | { kind: 'answersMismatch' };

interface ErrorLike {
  status?: unknown;
  code?: unknown;
}

export function toListeningError(e: unknown): ListeningError {
  const err = (e ?? {}) as ErrorLike;
  if (err.status === 0) return { kind: 'network' };
  switch (err.code) {
    case 'CLIP_NOT_FOUND':
      return { kind: 'audioNotReady' };
    case 'SESSION_ID_CONFLICT':
      return { kind: 'conflict' };
    case 'ANSWERS_MISMATCH':
    case 'INVALID_ANSWER':
    case 'QUESTION_NOT_IN_CLIP':
      return { kind: 'answersMismatch' };
    default:
      return { kind: 'unknown' };
  }
}

/** Audio chưa sẵn sàng (API-52): URL rỗng hoặc còn là `pending://` của seed. */
export function isAudioReady(audioUrl: string | null | undefined): boolean {
  return !!audioUrl && audioUrl.trim() !== '' && !audioUrl.startsWith('pending://');
}
