import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import { toCefrLevel } from '../../../core/infrastructure/http/cefrMapper';
import type { OnboardingRepository } from '../application/OnboardingRepository';
import type { OnboardingStatus, OnboardingStep } from '../application/types';

const STEPS: readonly OnboardingStep[] = ['surveyPending', 'placementPending', 'done'];

/**
 * Onboarding qua openapi: trạng thái lấy từ `GET /me` (`onboardingStatus`, `orientedLevel`, `cefrLevel`), khảo sát
 * `POST /onboarding/survey` (server ánh xạ theo `survey_level_rule`), bỏ Placement `POST /placement-test/start-from-beginning`.
 */
export function createApiOnboardingRepository(client: PelaClient): OnboardingRepository {
  return {
    getStatus: () =>
      call(async () => {
        const me = unwrap(await client.GET('/me'));
        const step = me.onboardingStatus as OnboardingStep | null | undefined;
        return {
          // Thiếu trạng thái: có cấp thì coi như xong, chưa có thì làm khảo sát.
          onboardingStatus: step && STEPS.includes(step) ? step : me.cefrLevel ? 'done' : 'surveyPending',
          orientedLevel: toCefrLevel(me.orientedLevel),
          cefrLevel: toCefrLevel(me.cefrLevel),
        } satisfies OnboardingStatus;
      }),
    submitSurvey: (answers) =>
      call(async () => {
        const r = unwrap(await client.POST('/onboarding/survey', { body: answers }));
        return { orientedLevel: r.orientedLevel, nextStep: r.nextStep };
      }),
    getSurveyAnswers: () => call(async () => unwrap(await client.GET('/onboarding/survey')).answers ?? null),
    startFromBeginning: () =>
      call(async () => {
        const r = unwrap(await client.POST('/placement-test/start-from-beginning'));
        return { onboardingStatus: r.onboardingStatus, orientedLevel: null, cefrLevel: r.cefrLevel } satisfies OnboardingStatus;
      }),
  };
}
