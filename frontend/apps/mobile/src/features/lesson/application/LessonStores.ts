import type { LessonContent, LessonResult, LessonSubmitInput } from './types';

/** Nội dung bài đã tải, lưu trên máy để học offline (kèm bestStars). Theo tài khoản. */
export interface LessonContentCache {
  load(userId: string, lessonId: string): Promise<unknown>;
  save(userId: string, content: LessonContent): Promise<void>;
}

/** Phiên học dở (Lesson.Practice.Resume). Một phiên dở cho mỗi bài. */
export interface LessonProgressStore {
  load(userId: string, lessonId: string): Promise<unknown>;
  save(userId: string, lessonId: string, state: unknown): Promise<void>;
  clear(userId: string, lessonId: string): Promise<void>;
}

/**
 * Hàng đợi nộp bài (bảng `outbox`, BR-13): giữ bản chờ tới khi server xác nhận. Kết quả server lưu theo
 * `sessionId` để màn kết quả đọc lại.
 */
export interface LessonOutbox {
  enqueue(userId: string, input: LessonSubmitInput): Promise<void>;
  pending(userId: string): Promise<LessonSubmitInput[]>;
  markSynced(userId: string, sessionId: string, result: LessonResult): Promise<void>;
  markFailed(userId: string, sessionId: string, message: string): Promise<void>;
  /** Bỏ hẳn bản chờ mà server không bao giờ nhận (vd. quá hạn, K36). */
  discard(userId: string, sessionId: string): Promise<void>;
  result(userId: string, sessionId: string): Promise<LessonResult | null>;
}
