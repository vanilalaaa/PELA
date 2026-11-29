import type { LessonContent, LessonResult, LessonSubmitInput } from './types';

export interface LessonRepository {
  getLesson(lessonId: string): Promise<LessonContent>;
  /** Nộp lô đáp án thô; gửi lại cùng `sessionId` là idempotent (API-9). */
  submit(input: LessonSubmitInput): Promise<LessonResult>;
}
