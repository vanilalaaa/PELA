import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { LevelRepository } from '../application/LevelRepository';
import { toLevelOverview, toLevelUpResult, toLevelUpTest } from './levelMappers';

/**
 * Đổi cấp (UC-25, BR-28) qua openapi: `GET /level-change/options`, `POST /level-up-tests` (đang có lượt còn giờ thì trả lại),
 * `POST /level-up-tests/{attemptId}/submit` (gửi lại trả kết quả cũ), `POST /level-change/down` rồi tải lại tuỳ chọn.
 */
export function createApiLevelRepository(client: PelaClient): LevelRepository {
  const getOverview = () => call(async () => toLevelOverview(unwrap(await client.GET('/level-change/options'))));
  /** Điểm đạt của kết quả lấy từ cấu hình (kết quả nộp bài của server không kèm). */
  let passPercent: number | null = null;
  const passPercentOf = async () => passPercent ?? (passPercent = (await getOverview()).testConfig.passPercent);

  return {
    getOverview: async () => {
      const o = await getOverview();
      passPercent = o.testConfig.passPercent;
      return o;
    },
    startLevelUpTest: (targetLevel) => call(async () => toLevelUpTest(unwrap(await client.POST('/level-up-tests', { body: { targetLevel } })))),
    submitLevelUpTest: (attemptId, answers) =>
      call(async () => {
        const r = unwrap(
          await client.POST('/level-up-tests/{attemptId}/submit', {
            params: { path: { attemptId } },
            body: { answers: answers.map((a) => ({ questionId: a.questionId, answer: a.answer })) },
          }),
        );
        return toLevelUpResult(r, await passPercentOf());
      }),
    moveDown: async (targetLevel) => {
      await call(async () => unwrap(await client.POST('/level-change/down', { body: { targetLevel } })));
      return getOverview();
    },
  };
}
