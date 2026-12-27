import { describe, expect, it, vi } from 'vitest';
import { createOnboardingUseCases, isOnboardingDone, onboardingEntry } from './onboardingUseCases';
import type { SurveyAnswers } from './types';

const ANSWERS: SurveyAnswers = {
  occupation: 'working',
  learningGoals: ['school', 'certificate', 'travel', 'work'],
  interests: [],
  dailyGoalMinutes: 20,
  selfAssessedLevel: null,
};

describe('onboarding (UC-02, Onboarding.Survey.SkipRule)', () => {
  it('kết quả khảo sát do server trả: định hướng và bước tiếp theo giữ nguyên', async () => {
    const uc = createOnboardingUseCases({
      getStatus: vi.fn(),
      submitSurvey: vi.fn(async () => ({ orientedLevel: 'A1' as const, nextStep: 'done' as const })),
      startFromBeginning: vi.fn(),
      getSurveyAnswers: vi.fn(),
    });
    expect(await uc.submitSurvey(ANSWERS)).toEqual({ orientedLevel: 'A1', nextStep: 'done', next: 'done' });
  });
  it('màn mở đầu theo trạng thái (UC-02 POST-1, BR-19)', () => {
    expect(onboardingEntry({ onboardingStatus: 'surveyPending', orientedLevel: null, cefrLevel: null })).toEqual({ screen: 'Survey' });
    expect(onboardingEntry({ onboardingStatus: 'placementPending', orientedLevel: 'B2', cefrLevel: null })).toEqual({
      screen: 'PlacementIntro',
      orientedLevel: 'B2',
    });
    expect(onboardingEntry({ onboardingStatus: 'done', orientedLevel: 'C1', cefrLevel: 'B1' })).toBeNull();
  });
  it('placementPending thiếu orientedLevel → làm lại khảo sát (dữ liệu hỏng)', () => {
    expect(onboardingEntry({ onboardingStatus: 'placementPending', orientedLevel: null, cefrLevel: null })).toEqual({ screen: 'Survey' });
  });
  it('isOnboardingDone chỉ đúng khi done', () => {
    expect(isOnboardingDone({ onboardingStatus: 'placementPending', orientedLevel: 'B1', cefrLevel: null })).toBe(false);
    expect(isOnboardingDone({ onboardingStatus: 'done', orientedLevel: null, cefrLevel: 'A1' })).toBe(true);
  });
  it('gửi tối đa 3 mục tiêu và trả bước kế tiếp', async () => {
    const submitSurvey = vi.fn(async (_answers: SurveyAnswers) => ({ orientedLevel: 'B1' as const, nextStep: 'placement' as const }));
    const uc = createOnboardingUseCases({ getStatus: vi.fn(), submitSurvey, startFromBeginning: vi.fn(), getSurveyAnswers: vi.fn() });
    expect(await uc.submitSurvey(ANSWERS)).toEqual({ orientedLevel: 'B1', nextStep: 'placement', next: 'placement' });
    expect(submitSurvey.mock.calls[0]?.[0]?.learningGoals).toEqual(['school', 'certificate', 'travel']);
  });
});
