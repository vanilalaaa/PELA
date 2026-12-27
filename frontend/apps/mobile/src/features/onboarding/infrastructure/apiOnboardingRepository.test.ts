import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../core/infrastructure/fakeServer';
import { learningModel } from '../../../core/infrastructure/fakeServer/learningModel';
import { LEVEL_SCENARIOS, defineLevelScenarios, levelModel, mapSurveyToLevel } from '../../../core/infrastructure/fakeServer/levelModel';
import { createApiClient } from '../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../core/infrastructure/http/tokenStore';
import { registerAuthHandlers } from '../../auth/infrastructure/mock/authHandlers';
import type { SurveyAnswers } from '../application/types';
import { createApiOnboardingRepository } from './ApiOnboardingRepository';
import { registerOnboardingHandlers } from './mock/onboardingHandlers';

const ME = 'de5e0000-0000-4000-8000-000000000001';
const ANSWERS: SurveyAnswers = { occupation: 'working', learningGoals: ['work'], interests: [], dailyGoalMinutes: 20, selfAssessedLevel: 'B2' };

async function setup() {
  const server = createFakeServer({ now: () => Date.parse('2026-12-18T03:00:00Z') });
  const levels = levelModel(server, learningModel(server));
  defineLevelScenarios(server);
  registerAuthHandlers(server, { learnerState: () => levels.me() });
  registerOnboardingHandlers(server, levels);
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));
  return { server, levels, repo: createApiOnboardingRepository(client) };
}

describe('survey_level_rule (V16): luật khớp theo priority, {} là A1', () => {
  it.each([['C2'], ['C1'], ['B2'], ['B1'], ['A2']] as const)('tự đánh giá %s → %s', (level) => {
    expect(mapSurveyToLevel({ ...ANSWERS, selfAssessedLevel: level })).toBe(level);
  });
  it('không chọn hoặc A1 → A1 (luật mặc định)', () => {
    expect(mapSurveyToLevel({ ...ANSWERS, selfAssessedLevel: null })).toBe('A1');
    expect(mapSurveyToLevel({ ...ANSWERS, selfAssessedLevel: 'A1' })).toBe('A1');
  });
});

describe('ApiOnboardingRepository (server giả)', () => {
  it('/me trả trạng thái từ server giả: mới vào là surveyPending', async () => {
    const { repo } = await setup();
    expect(await repo.getStatus()).toEqual({ onboardingStatus: 'surveyPending', orientedLevel: null, cefrLevel: null });
  });

  it('khảo sát B2 → định hướng B2, nextStep placement, /me đổi sang placementPending', async () => {
    const { repo } = await setup();
    expect(await repo.submitSurvey(ANSWERS)).toEqual({ orientedLevel: 'B2', nextStep: 'placement' });
    expect(await repo.getStatus()).toEqual({ onboardingStatus: 'placementPending', orientedLevel: 'B2', cefrLevel: null });
  });

  it('gửi lại khảo sát không đổi cấp định hướng (BR-19)', async () => {
    const { repo } = await setup();
    await repo.submitSurvey(ANSWERS);
    expect(await repo.submitSurvey({ ...ANSWERS, selfAssessedLevel: 'A2' })).toMatchObject({ orientedLevel: 'B2', nextStep: 'placement' });
  });

  it('khảo sát ra A1 → xếp A1 ngay, nextStep done', async () => {
    const { repo } = await setup();
    expect(await repo.submitSurvey({ ...ANSWERS, selfAssessedLevel: null })).toEqual({ orientedLevel: 'A1', nextStep: 'done' });
    expect(await repo.getStatus()).toEqual({ onboardingStatus: 'done', orientedLevel: 'A1', cefrLevel: 'A1' });
  });

  it('kịch bản survey.toPlacement và survey.toA1 ép cấp định hướng', async () => {
    const a = await setup();
    a.server.setScenario(LEVEL_SCENARIOS.surveyToA1, true);
    expect((await a.repo.submitSurvey(ANSWERS)).nextStep).toBe('done');
    const b = await setup();
    b.server.setScenario(LEVEL_SCENARIOS.surveyToPlacement, true);
    expect(await b.repo.submitSurvey({ ...ANSWERS, selfAssessedLevel: null })).toEqual({ orientedLevel: 'B1', nextStep: 'placement' });
  });

  it('thiếu trường bắt buộc → 422', async () => {
    const { repo } = await setup();
    await expect(repo.submitSurvey({ ...ANSWERS, learningGoals: [] })).rejects.toMatchObject({ status: 422 });
    await expect(repo.submitSurvey({ ...ANSWERS, occupation: 'other', occupationOther: ' ' })).rejects.toMatchObject({ status: 422 });
  });

  it('"Bắt đầu từ đầu": trước khảo sát 409 SURVEY_REQUIRED; sau khảo sát → A1 done; lần hai 409 PLACEMENT_NOT_REQUIRED', async () => {
    const { repo } = await setup();
    await expect(repo.startFromBeginning()).rejects.toMatchObject({ status: 409, code: 'SURVEY_REQUIRED' });
    await repo.submitSurvey(ANSWERS);
    expect(await repo.startFromBeginning()).toEqual({ onboardingStatus: 'done', orientedLevel: null, cefrLevel: 'A1' });
    await expect(repo.startFromBeginning()).rejects.toMatchObject({ status: 409, code: 'PLACEMENT_NOT_REQUIRED' });
  });
});

describe('Hồ sơ học tập (server giả): đọc và gửi lại khảo sát', () => {
  it('chưa khảo sát thì null; gửi rồi đọc lại đúng câu trả lời', async () => {
    const { repo } = await setup();
    expect(await repo.getSurveyAnswers()).toBeNull();
    await repo.submitSurvey(ANSWERS);
    expect(await repo.getSurveyAnswers()).toMatchObject({ occupation: 'working', dailyGoalMinutes: 20, selfAssessedLevel: 'B2' });
  });

  it('gửi lại sau onboarding: lưu mục tiêu mới, không đổi cấp định hướng (BR-19)', async () => {
    const { repo, levels } = await setup();
    await repo.submitSurvey(ANSWERS);
    const again = await repo.submitSurvey({ ...ANSWERS, dailyGoalMinutes: 10, selfAssessedLevel: 'A1' });
    expect(again.orientedLevel).toBe('B2');
    expect(await repo.getSurveyAnswers()).toMatchObject({ dailyGoalMinutes: 10 });
    expect(levels.state().dailyGoalMinutes).toBe(10);
  });
});
