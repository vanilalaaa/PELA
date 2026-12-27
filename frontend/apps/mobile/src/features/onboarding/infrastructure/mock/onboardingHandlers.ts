import type { Schemas } from '@pela/api-contract';
import { fail, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import { LEVEL_SCENARIOS, mapSurveyToLevel, type LevelModel } from '../../../../core/infrastructure/fakeServer/levelModel';

/**
 * `POST /onboarding/survey` và `POST /placement-test/start-from-beginning` của server giả (UC-02, UC-03).
 * Lần đầu: ánh xạ cấp định hướng theo `survey_level_rule` (AS-3); A1 → xếp A1, `nextStep = done`; cao hơn → `placement`.
 * Gửi lại chỉ lưu hồ sơ (sở thích, mục tiêu phút học…), không đổi cấp định hướng (BR-19), như `SurveyService`.
 * `GET /onboarding/survey` trả câu trả lời đã lưu (màn sửa Hồ sơ học tập); danh sách câu hỏi để trống vì app dựng câu sẵn.
 */

const OCCUPATIONS = ['high_school', 'university', 'working', 'other'];
const DAILY_MINUTES = [5, 10, 20, 30];
const MAX_GOALS = 3;

const invalid = (field: string) => fail(422, 'VALIDATION_FAILED', { details: [{ field, code: 'INVALID' }] });

export function registerOnboardingHandlers(server: FakeServer, model: LevelModel): void {
  server.on('POST /onboarding/survey', (req) => {
    const a = (req.body ?? {}) as Schemas['SurveyAnswers'];
    if (!a.occupation || !OCCUPATIONS.includes(a.occupation)) return invalid('occupation');
    if (a.occupation === 'other' && !a.occupationOther?.trim()) return invalid('occupationOther');
    if (!Array.isArray(a.learningGoals) || a.learningGoals.length < 1 || a.learningGoals.length > MAX_GOALS) return invalid('learningGoals');
    if (a.dailyGoalMinutes == null || !DAILY_MINUTES.includes(a.dailyGoalMinutes)) return invalid('dailyGoalMinutes');

    const s = model.state();
    const occupationOther = a.occupation === 'other' ? (a.occupationOther ?? null) : null;
    s.surveyAnswers = { ...a, occupationOther };
    s.interests = a.interests ?? [];
    s.dailyGoalMinutes = a.dailyGoalMinutes;
    if (!s.surveyAnswered) {
      const forced = server.isScenario(LEVEL_SCENARIOS.surveyToA1) ? 'A1' : server.isScenario(LEVEL_SCENARIOS.surveyToPlacement) ? 'B1' : null;
      const oriented = forced ?? mapSurveyToLevel(a);
      s.surveyAnswered = true;
      s.orientedLevel = oriented;
      if (oriented === 'A1') {
        s.cefrLevel = 'A1';
        s.onboardingStatus = 'done';
      } else {
        s.onboardingStatus = 'placementPending';
      }
    }
    model.commit();
    return reply(200, {
      orientedLevel: s.orientedLevel!,
      nextStep: s.onboardingStatus === 'placementPending' ? 'placement' : 'done',
      status: { onboardingStatus: s.onboardingStatus, orientedLevel: s.orientedLevel, cefrLevel: s.cefrLevel },
    });
  });

  server.on('GET /onboarding/survey', () => {
    const s = model.state();
    return reply(200, {
      questions: [],
      answers: (s.surveyAnswers ?? null) as Schemas['SurveyAnswers'] | null,
      status: { onboardingStatus: s.onboardingStatus, orientedLevel: s.orientedLevel, cefrLevel: s.cefrLevel },
    });
  });

  server.on('POST /placement-test/start-from-beginning', () => {
    const s = model.state();
    if (s.onboardingStatus === 'surveyPending') return fail(409, 'SURVEY_REQUIRED');
    if (s.placement) return fail(409, 'PLACEMENT_ALREADY_TAKEN');
    if (s.onboardingStatus === 'done') return fail(409, 'PLACEMENT_NOT_REQUIRED');
    s.cefrLevel = 'A1';
    s.onboardingStatus = 'done';
    model.commit();
    return reply(200, { cefrLevel: 'A1' as const, onboardingStatus: 'done' as const });
  });
}
