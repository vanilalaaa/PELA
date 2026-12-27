import onboardingFixture from '@pela/fixtures/mock/onboarding.json';
import type { Schemas } from '@pela/api-contract';
import type { CefrLevel } from '../../../domain/types';
import type { FakeServer } from './createFakeServer';
import { LEVELS, type LearningModel } from './learningModel';

/**
 * Trạng thái onboarding, cấp hiện tại, lượt Placement và lượt Level-Up của server giả (UC-02, UC-03, UC-25; BR-19, BR-28, AS-12).
 * Một nguồn cho `/me`, khảo sát, Placement, đổi cấp, Trang chủ, Lộ trình và Xếp hạng (thay cho kho mock cũ và các import chéo).
 * Quy tắc và cấu hình lấy theo seed (`onboarding.json`); đề sinh bằng `generateItems` với seed từ id lượt, không dùng ngẫu nhiên.
 */

export const LEVEL_SETTINGS = onboardingFixture.settings;
const DAY = 86_400_000;
/** Cấp mặc định khi chưa xếp (Home, Lộ trình của dev): khớp learner 1 của seed. */
export const DEFAULT_LEVEL: CefrLevel = 'A2';

export const LEVEL_SCENARIOS = {
  surveyToPlacement: 'survey.toPlacement',
  surveyToA1: 'survey.toA1',
  placementPass: 'placement.pass',
  placementFail: 'placement.fail',
  placementShortDeadline: 'placement.shortDeadline',
  placementUnavailable: 'placement.unavailable',
  levelCooldown: 'level.cooldown',
  levelPass: 'level.pass',
  levelFail: 'level.fail',
  levelShortDeadline: 'level.shortDeadline',
} as const;
export const LEVEL_SCENARIO_DESCRIPTIONS: Record<string, string> = {
  [LEVEL_SCENARIOS.surveyToPlacement]: 'Khảo sát: ép ra cấp định hướng B1, sang Placement',
  [LEVEL_SCENARIOS.surveyToA1]: 'Khảo sát: ép ra cấp định hướng A1, bỏ Placement',
  [LEVEL_SCENARIOS.placementPass]: 'Placement: ép kết quả đạt (100%)',
  [LEVEL_SCENARIOS.placementFail]: 'Placement: ép kết quả trượt (30%, xếp theo placement.fallback_tiers)',
  [LEVEL_SCENARIOS.placementShortDeadline]: 'Placement: hạn nộp chỉ còn 75 giây (thử cảnh báo và hết giờ)',
  [LEVEL_SCENARIOS.placementUnavailable]: 'Placement: cấp ra đề chưa đủ câu đã phát hành (503 PLACEMENT_UNAVAILABLE)',
  [LEVEL_SCENARIOS.levelCooldown]: 'Đổi cấp: đang trong thời gian chờ sau lượt trượt (409 COOLDOWN_ACTIVE)',
  [LEVEL_SCENARIOS.levelPass]: 'Đổi cấp: ép kết quả Level-Up đạt (100%)',
  [LEVEL_SCENARIOS.levelFail]: 'Đổi cấp: ép kết quả Level-Up trượt (60%)',
  [LEVEL_SCENARIOS.levelShortDeadline]: 'Đổi cấp: hạn làm bài chỉ còn 75 giây',
};

export interface AssessmentAttempt {
  attemptId: string;
  /** Placement: cấp định hướng; Level-Up: cấp đích. */
  level: CefrLevel;
  /** Cấp ra đề (Placement: thấp hơn định hướng một bậc; Level-Up: cấp đích). */
  testedLevel: CefrLevel;
  fromLevel: CefrLevel;
  startedAt: string;
  deadlineAt: string;
  result: Record<string, unknown> | null;
}

interface LevelState {
  onboardingStatus: 'surveyPending' | 'placementPending' | 'done';
  orientedLevel: CefrLevel | null;
  cefrLevel: CefrLevel | null;
  surveyAnswered: boolean;
  /** Sở thích trong khảo sát (`learner_profile.interests`), dùng xếp chủ đề Writing hợp sở thích lên trước. */
  interests: string[];
  /** Mục tiêu phút học trong khảo sát (`learner_profile.daily_goal_minutes`); null = chưa trả lời. Cỡ Challenge theo mục tiêu này. */
  dailyGoalMinutes?: number | null;
  /** Câu trả lời khảo sát đã lưu (`learner_profile`), trả ở `GET /onboarding/survey`; null = chưa khảo sát. */
  surveyAnswers?: Record<string, unknown> | null;
  placement: AssessmentAttempt | null;
  levelUp: { current: AssessmentAttempt | null; nextAttemptAt: string | null; history: AssessmentAttempt[] };
}

const initial = (): LevelState => ({
  onboardingStatus: 'surveyPending',
  orientedLevel: null,
  cefrLevel: null,
  surveyAnswered: false,
  interests: [],
  dailyGoalMinutes: null,
  surveyAnswers: null,
  placement: null,
  levelUp: { current: null, nextAttemptAt: null, history: [] },
});

type Rule = { answerPattern: Record<string, string>; cefrLevel: string; priority: number };

/** Giá trị trả lời theo `field_key` của V16. */
function fieldValues(answers: Schemas['SurveyAnswers']): Record<string, string[]> {
  return {
    occupation: answers.occupation ? [answers.occupation] : [],
    learning_goals: answers.learningGoals ?? [],
    interests: answers.interests ?? [],
    daily_goal_minutes: answers.dailyGoalMinutes != null ? [String(answers.dailyGoalMinutes)] : [],
    self_assessed_level: answers.selfAssessedLevel ? [answers.selfAssessedLevel] : [],
  };
}

/** Ánh xạ khảo sát → cấp định hướng theo `survey_level_rule` (AS-3): luật khớp đầu tiên theo priority tăng dần. */
export function mapSurveyToLevel(answers: Schemas['SurveyAnswers']): CefrLevel {
  const values = fieldValues(answers);
  const rules = [...(onboardingFixture.surveyLevelRules as Rule[])].sort((a, b) => a.priority - b.priority);
  const hit = rules.find((r) => Object.entries(r.answerPattern).every(([key, want]) => values[key]?.includes(want)));
  return (hit?.cefrLevel ?? 'A1') as CefrLevel;
}

/** Cấp xếp khi trượt Placement: bậc có `minPercent` lớn nhất ≤ tỉ lệ đúng, so theo cận dưới, không làm tròn (BR-19). */
export function fallbackLevel(oriented: CefrLevel, correct: number, total: number): CefrLevel {
  const tiers = (onboardingFixture.fallbackTiers as Record<string, { minPercent: number; level: string }[]>)[oriented] ?? [{ minPercent: 0, level: 'A1' }];
  const pick = [...tiers].filter((t) => correct * 100 >= t.minPercent * total).sort((a, b) => b.minPercent - a.minPercent)[0];
  return (pick?.level ?? 'A1') as CefrLevel;
}

export const levelBelow = (level: CefrLevel): CefrLevel => LEVELS[Math.max(0, LEVELS.indexOf(level) - 1)]!;

export interface LevelModel {
  state(): LevelState;
  commit(): void;
  /** Cấp hiện tại; chưa xếp thì mặc định của dev. */
  currentLevel(): CefrLevel;
  me(): { onboardingStatus: LevelState['onboardingStatus']; orientedLevel: CefrLevel | null; cefrLevel: CefrLevel | null };
  /** Số câu Placement trong [min, max] theo id lượt (không ngẫu nhiên). */
  placementQuestionCount(attemptId: string): number;
  /** Đề của một lượt: sinh lại tất định từ id lượt, kèm đáp án để chấm. */
  questions(kind: 'placement' | 'levelUp', attempt: AssessmentAttempt): ReturnType<LearningModel['assessmentItems']>;
  deadlineMs(kind: 'placement' | 'levelUp'): number;
  /** Dev UI Kit: về surveyPending, xóa lượt Placement. */
  resetOnboarding(): void;
  /** Dev UI Kit: xóa lượt Level-Up và thời gian chờ, giữ cấp hiện tại. */
  resetLevel(): void;
  reset(): void;
}

export function levelModel(server: FakeServer, learning: LearningModel): LevelModel {
  const slice = server.slice<LevelState>('level', initial);
  const s = () => slice.get();
  const model: LevelModel = {
    state: s,
    commit: () => slice.set(s()),
    currentLevel: () => s().cefrLevel ?? DEFAULT_LEVEL,
    me: () => ({ onboardingStatus: s().onboardingStatus, orientedLevel: s().orientedLevel, cefrLevel: s().cefrLevel }),
    placementQuestionCount(attemptId) {
      const { placementQuestionCountMin: min, placementQuestionCountMax: max } = LEVEL_SETTINGS;
      let h = 0;
      for (const c of attemptId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      return min + (h % (max - min + 1));
    },
    questions(kind, attempt) {
      const count = kind === 'placement' ? model.placementQuestionCount(attempt.attemptId) : LEVEL_SETTINGS.levelUpQuestionCount;
      return learning.assessmentItems(attempt.testedLevel, `${kind}:${attempt.attemptId}`, count);
    },
    deadlineMs(kind) {
      const short = server.isScenario(kind === 'placement' ? LEVEL_SCENARIOS.placementShortDeadline : LEVEL_SCENARIOS.levelShortDeadline);
      if (short) return LEVEL_SETTINGS.shortDeadlineSeconds * 1000;
      return (kind === 'placement' ? LEVEL_SETTINGS.abandonTimeoutMinutes : LEVEL_SETTINGS.levelUpDurationMinutes) * 60_000;
    },
    resetOnboarding() {
      const { levelUp } = s();
      slice.set({ ...initial(), levelUp });
    },
    resetLevel() {
      s().levelUp = initial().levelUp;
      slice.set(s());
    },
    reset() {
      slice.set(initial());
    },
  };
  return model;
}

export function defineLevelScenarios(server: FakeServer): void {
  for (const [id, description] of Object.entries(LEVEL_SCENARIO_DESCRIPTIONS)) server.defineScenario({ id, description });
}

export { DAY };
