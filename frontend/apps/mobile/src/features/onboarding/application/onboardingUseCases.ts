import type { OnboardingRepository } from './OnboardingRepository';
import type { SurveyDraftStore } from './SurveyDraftStore';
import { parseSurveyDraft, resumeStep, type SurveyDraft } from './survey';
import type { OnboardingEntry, OnboardingNextStep, OnboardingStatus, SurveyAnswers, SurveyResult } from './types';

export const MAX_LEARNING_GOALS = 3;

/** Đã xong onboarding (khảo sát xong và đã xếp trình độ, kể cả A1 bỏ Placement). */
export function isOnboardingDone(status: OnboardingStatus): boolean {
  return status.onboardingStatus === 'done';
}

/**
 * Màn mở đầu khi mở lại app: surveyPending → Survey; placementPending → PlacementIntro (BR-19: chưa
 * làm bài thì làm tiếp, không làm lại khảo sát); done → null (MainTabs). Thiếu orientedLevel thì coi
 * như dữ liệu hỏng và cho làm lại khảo sát.
 */
export function onboardingEntry(status: OnboardingStatus): OnboardingEntry {
  if (status.onboardingStatus === 'done') return null;
  if (status.onboardingStatus === 'placementPending' && status.orientedLevel) {
    return { screen: 'PlacementIntro', orientedLevel: status.orientedLevel };
  }
  return { screen: 'Survey' };
}

export interface OnboardingUseCases {
  getStatus(): Promise<OnboardingStatus>;
  submitSurvey(answers: SurveyAnswers): Promise<SurveyResult & { next: OnboardingNextStep }>;
  /** UC-03 A1: bỏ Placement, xếp A1 (không làm bài được nữa, BR-19). */
  startFromBeginning(): Promise<OnboardingStatus>;
  /** Bản nháp khảo sát của tài khoản (ROB-1); hỏng hoặc của tài khoản khác thì null. */
  loadSurveyDraft(userId: string): Promise<SurveyDraft | null>;
  /** Lưu nháp; lỗi lưu không chặn người dùng (chỉ mất khả năng khôi phục). */
  saveSurveyDraft(userId: string, draft: SurveyDraft): Promise<void>;
  /** Câu trả lời đã lưu để sửa sau onboarding (Onboarding.Profile.Store). */
  getSurveyAnswers(): Promise<unknown>;
  /** Gửi lại khảo sát đã sửa: server chỉ lưu hồ sơ, không đổi cấp (BR-19). Không đụng nháp onboarding. */
  updateSurvey(answers: SurveyAnswers): Promise<void>;
}

/** Kho nháp rỗng (test, hoặc khi không có DB). */
const NO_DRAFTS: SurveyDraftStore = { load: async () => null, save: async () => undefined, clear: async () => undefined };

export function createOnboardingUseCases(repo: OnboardingRepository, drafts: SurveyDraftStore = NO_DRAFTS): OnboardingUseCases {
  return {
    getStatus: () => repo.getStatus(),
    async submitSurvey(answers) {
      const result = await repo.submitSurvey({ ...answers, learningGoals: answers.learningGoals.slice(0, MAX_LEARNING_GOALS) });
      // Gửi xong thì bỏ nháp; xoá lỗi cũng không làm hỏng kết quả đã lưu ở server.
      await drafts.clear().catch(() => undefined);
      return { ...result, next: result.nextStep };
    },
    startFromBeginning: () => repo.startFromBeginning(),
    async loadSurveyDraft(userId) {
      try {
        const draft = parseSurveyDraft(await drafts.load(userId));
        return draft ? { ...draft, step: resumeStep(draft) } : null;
      } catch {
        return null;
      }
    },
    saveSurveyDraft: (userId, draft) => drafts.save(userId, draft).catch(() => undefined),
    getSurveyAnswers: () => repo.getSurveyAnswers(),
    async updateSurvey(answers) {
      await repo.submitSurvey({ ...answers, learningGoals: answers.learningGoals.slice(0, MAX_LEARNING_GOALS) });
    },
  };
}
