import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { LessonRepository } from '../application/LessonRepository';
import { toLessonContent, toLessonResult } from './lessonMappers';

/**
 * Bài học qua `GET /v1/lessons/{id}` và `POST /v1/lessons/{id}/complete` (Bảng 6.5; hình dạng theo openapi). Gửi lại cùng
 * `sessionId` là idempotent: 409 `SESSION_ID_CONFLICT` nếu nội dung khác, 422 `LESSON_INCOMPLETE` khi còn câu chưa xong.
 */
export function createApiLessonRepository(client: PelaClient): LessonRepository {
  return {
    getLesson: (lessonId) => call(async () => toLessonContent(unwrap(await client.GET('/lessons/{lessonId}', { params: { path: { lessonId } } })))),
    submit: (input) =>
      call(async () =>
        toLessonResult(
          unwrap(
            await client.POST('/lessons/{lessonId}/complete', {
              params: { path: { lessonId: input.lessonId } },
              body: {
                sessionId: input.sessionId,
                startedAt: input.startedAt,
                completedAt: input.completedAt,
                answers: input.answers.map((a) => ({ questionId: a.questionId, answer: a.answer, answeredAt: a.answeredAt, attemptNo: a.attemptNo })),
              },
            }),
          ),
        ),
      ),
  };
}
