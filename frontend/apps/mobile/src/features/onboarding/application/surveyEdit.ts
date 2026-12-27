import { EMPTY_SURVEY_DRAFT, isStepValid, parseSurveyDraft, toSurveyAnswers, type SurveyDraft, type SurveyStep } from './survey';
import type { DailyGoalMinutes, SurveyAnswers } from './types';

/**
 * Sửa câu trả lời khảo sát sau onboarding (UC-02, Onboarding.Profile.Store: "editable later"). Gửi lại `POST /onboarding/survey`
 * chỉ lưu hồ sơ, không đổi cấp định hướng hay cấp hiện tại (BR-19), nên không làm lại bài xếp lớp. Hàm thuần, có test.
 */

/** Câu được sửa: vai trò, mục tiêu, chủ đề yêu thích, thời gian học mỗi ngày. */
const EDITABLE_STEPS: readonly SurveyStep[] = [0, 1, 2, 3];
/** Câu tự đánh giá trình độ: không đổi được cấp (đổi cấp ở màn Đổi cấp bậc) nên ẩn, gửi lại giá trị đã lưu. */
const SELF_ASSESSED_STEP: SurveyStep = 4;

export interface SurveyEditForm {
  /** Các câu hiện trên màn, theo thứ tự. */
  steps: SurveyStep[];
  /** Câu trả lời đã lưu (điền sẵn), để biết người dùng đã sửa chưa. */
  initial: SurveyDraft;
}

/**
 * Dựng màn sửa từ câu trả lời đã lưu (`GET /onboarding/survey`). Dữ liệu sai khuôn thì bỏ phần sai, như nháp onboarding.
 * Chưa có câu tự đánh giá (tài khoản cũ) thì hiện thêm câu đó, để câu trả lời gửi lại đủ các câu bắt buộc.
 */
export function surveyEditForm(saved: unknown): SurveyEditForm {
  const initial: SurveyDraft = { ...(parseSurveyDraft(saved ?? {}) ?? EMPTY_SURVEY_DRAFT), step: 0 };
  const steps = initial.selfAssessedLevel === null ? [...EDITABLE_STEPS, SELF_ASSESSED_STEP] : [...EDITABLE_STEPS];
  return { steps, initial };
}

const sameSet = <T>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Đã sửa so với lúc mở màn chưa (thứ tự chọn không tính). */
export function isSurveyEdited(initial: SurveyDraft, draft: SurveyDraft): boolean {
  return (
    initial.occupation !== draft.occupation ||
    (draft.occupation === 'other' && initial.occupationOther.trim() !== draft.occupationOther.trim()) ||
    !sameSet(initial.learningGoals, draft.learningGoals) ||
    !sameSet(initial.interests, draft.interests) ||
    initial.dailyGoalMinutes !== draft.dailyGoalMinutes ||
    initial.selfAssessedLevel !== draft.selfAssessedLevel
  );
}

/** Câu trả lời gửi lại; null khi còn câu chưa hợp lệ (kể cả câu ẩn). Câu tự đánh giá giữ nguyên giá trị đã lưu. */
export function editedSurveyAnswers(form: SurveyEditForm, draft: SurveyDraft): SurveyAnswers | null {
  if (!form.steps.every((s) => isStepValid(s, draft))) return null;
  return toSurveyAnswers(draft);
}

export interface SurveyEditSaveDeps {
  /** `POST /onboarding/survey`; lỗi ném lại cho màn báo. */
  submit(answers: SurveyAnswers): Promise<void>;
  /** Ghi mục tiêu mới vào config đồng bộ trên máy, để Daily làm offline ra đúng số câu trước cả lần kéo sau. */
  setLocalDailyGoal(minutes: DailyGoalMinutes): Promise<void>;
  /** Kéo đồng bộ một lần: server gửi config mới (version đổi theo mục tiêu) và đè giá trị vừa ghi. */
  requestPull(): void;
  /** Màn đang giữ dữ liệu cũ (Luyện tập: "Ôn N câu") tải lại ở lần focus kế tiếp. */
  markChanged(): void;
}

/** Lưu thành công rồi mới cập nhật máy; ghi config trên máy lỗi thì vẫn tính là đã lưu (lần kéo sau sẽ sửa). */
export async function saveSurveyEdit(deps: SurveyEditSaveDeps, answers: SurveyAnswers): Promise<void> {
  await deps.submit(answers);
  await deps.setLocalDailyGoal(answers.dailyGoalMinutes).catch(() => undefined);
  deps.requestPull();
  deps.markChanged();
}
