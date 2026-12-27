/**
 * Lỗi khi tải hoặc nộp bài Writing, đổi thành trạng thái để màn hiển thị (mã lỗi theo openapi). Không phụ thuộc lớp HTTP:
 * chỉ đọc `status`, `code`, `details` của lỗi đã chuẩn hóa.
 */
export type WritingError =
  | { kind: 'offline' }
  | { kind: 'network' }
  | { kind: 'unknown' }
  /** 422 LEVEL_REQUIRED: chưa có trình độ (chưa xếp lớp). */
  | { kind: 'levelRequired' }
  /** 422 WORD_COUNT_OUT_OF_RANGE (Writing.Submit.Limit). */
  | { kind: 'wordCount'; wordCount: number | null; minWords: number | null; maxWords: number | null }
  /** 429 WRITING_QUOTA_EXCEEDED (BR-29): bài đã được giữ dạng nháp, nộp lại cùng id ngày sau. */
  | { kind: 'quota'; dailyLimit: number | null; resetsAt: string | null }
  /** 404 PROMPT_NOT_FOUND: đề đã ngừng dùng hoặc đề AI không còn hợp lệ. */
  | { kind: 'promptNotFound' }
  /** 409 SUBMISSION_ID_CONFLICT. */
  | { kind: 'conflict' }
  /** 409 DRAFT_DELETED (API-91): nháp vừa bị xóa ở máy khác trong lúc nộp, bài chưa được nộp. */
  | { kind: 'draftDeleted' }
  /** 404 SUBMISSION_NOT_FOUND: bài không còn (vd. tài khoản khác trên cùng máy). */
  | { kind: 'submissionNotFound' };

interface ErrorLike {
  status?: unknown;
  code?: unknown;
  details?: unknown;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === 'string' ? v : null);

export function toWritingError(e: unknown): WritingError {
  const err = (e ?? {}) as ErrorLike;
  const details = (err.details ?? {}) as Record<string, unknown>;
  if (err.status === 0) return { kind: 'network' };
  switch (err.code) {
    case 'LEVEL_REQUIRED':
    // GET /roadmap (lấy topic) trả 409 khi chưa có trình độ: cùng trạng thái màn.
    case 'ONBOARDING_INCOMPLETE':
      return { kind: 'levelRequired' };
    case 'WORD_COUNT_OUT_OF_RANGE':
      return { kind: 'wordCount', wordCount: num(details.wordCount), minWords: num(details.minWords), maxWords: num(details.maxWords) };
    case 'WRITING_QUOTA_EXCEEDED':
      return { kind: 'quota', dailyLimit: num(details.dailyLimit), resetsAt: str(details.resetsAt) };
    case 'PROMPT_NOT_FOUND':
      return { kind: 'promptNotFound' };
    case 'SUBMISSION_ID_CONFLICT':
      return { kind: 'conflict' };
    case 'DRAFT_DELETED':
      return { kind: 'draftDeleted' };
    case 'SUBMISSION_NOT_FOUND':
      return { kind: 'submissionNotFound' };
    default:
      return { kind: 'unknown' };
  }
}
