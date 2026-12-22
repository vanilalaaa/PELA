import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { PlacementRepository } from '../application/PlacementRepository';
import { toPlacementAttempt, toPlacementResult } from './placementMappers';

/**
 * Placement qua openapi (UC-03, BR-19): `POST /placement-test/start` (một lượt; đang có lượt còn hạn thì trả lại, `resumed`),
 * `POST /placement-test/{attemptId}/submit` (server chấm lại từ đáp án thô, gửi lại trả kết quả cũ).
 */
export function createApiPlacementRepository(client: PelaClient): PlacementRepository {
  return {
    start: () => call(async () => toPlacementAttempt(unwrap(await client.POST('/placement-test/start')))),
    submit: (attemptId, answers) =>
      call(async () =>
        toPlacementResult(
          unwrap(
            await client.POST('/placement-test/{attemptId}/submit', {
              params: { path: { attemptId } },
              body: { answers: answers.map((a) => ({ questionId: a.questionId, answer: a.answer })) },
            }),
          ),
        ),
      ),
  };
}
