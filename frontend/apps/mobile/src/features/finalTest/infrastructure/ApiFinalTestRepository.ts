import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { FinalTestRepository } from '../application/FinalTestRepository';
import type { FinalTestStatus } from '../application/types';
import { DEFAULT_PASS_PERCENT, lastFailedAttemptId, statusFromResult, toFinalTestPaper, toFinalTestResult, toFinalTestStatus } from './finalTestMappers';

/**
 * Final Test qua `/v1/roadmap/{topicId}` và `/v1/topics/{topicId}/final-test/*` (Bảng 6.5; hình dạng theo openapi).
 * Nộp lại lượt đã chấm backend trả 200 kèm kết quả cũ (API-64, không cần đổi), 409 vẫn được xử lý.
 */
export function createApiFinalTestRepository(client: PelaClient): FinalTestRepository {
  const getStatus = (topicId: string): Promise<FinalTestStatus> =>
    call(async () => {
      const [topic, attempts] = await Promise.all([
        client.GET('/roadmap/{topicId}', { params: { path: { topicId } } }).then(unwrap),
        client.GET('/topics/{topicId}/final-test/attempts', { params: { path: { topicId } } }).then(unwrap),
      ]);
      const failedId = attempts.finalTestStatus === 'passed' ? null : lastFailedAttemptId(attempts);
      const recommended = failedId
        ? unwrap(await client.GET('/topics/{topicId}/final-test/{attemptId}/result', { params: { path: { topicId, attemptId: failedId } } })).recommendedLessons.map((l) => ({
            lessonId: l.lessonId,
            order: l.orderIndex,
            missedCount: l.missedCount,
          }))
        : [];
      return toFinalTestStatus(topic, attempts, recommended);
    });

  return {
    getStatus,
    start: (topicId) =>
      call(async () => toFinalTestPaper(unwrap(await client.POST('/topics/{topicId}/final-test/start', { params: { path: { topicId } } })), topicId)),
    submit: (input) =>
      call(async () => {
        const dto = unwrap(
          await client.POST('/topics/{topicId}/final-test/{attemptId}/submit', {
            params: { path: { topicId: input.topicId, attemptId: input.attemptId } },
            body: { answers: input.answers.map((a) => ({ questionId: a.questionId, answer: a.answer })) },
          }),
        );
        // Đã nộp thành công: không để lỗi đọc lại trạng thái làm mất kết quả (chỉ thiếu tên Topic và số sao mở khóa).
        const status = await getStatus(input.topicId).catch(() =>
          statusFromResult(dto, { topicName: '', topicOrder: 0, starsRequiredToUnlock: 0, passPercent: DEFAULT_PASS_PERCENT, questionCount: dto.totalCount }),
        );
        return toFinalTestResult(dto, status);
      }),
  };
}
