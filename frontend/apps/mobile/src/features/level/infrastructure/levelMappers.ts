import type { Schemas } from '@pela/api-contract';
import type { CefrLevel } from '../../../domain/types';
import type { LevelOverview, LevelUpQuestion, LevelUpResult, LevelUpTest } from '../application/types';

type OptionsDto = {
  currentLevel: CefrLevel;
  levels: { level: CefrLevel; direction: 'up' | 'down'; status: string }[];
  testConfig: { questionCount: number; durationMinutes: number; passPercent: number; cooldownDays: number };
  nextAttemptAt?: string | null;
  inProgress?: { attemptId: string; targetLevel: CefrLevel; deadlineAt: string } | null;
  serverTime: string;
};

/** Tuỳ chọn đổi cấp: bỏ cấp hiện tại; `cooldownDays` của server là số ngày chờ sau lượt trượt (`retryWaitDays`). */
export const toLevelOverview = (dto: OptionsDto): LevelOverview => ({
  currentLevel: dto.currentLevel,
  options: dto.levels.filter((l) => l.level !== dto.currentLevel).map((l) => ({ cefrLevel: l.level, direction: l.direction })),
  testConfig: {
    questionCount: dto.testConfig.questionCount,
    durationMinutes: dto.testConfig.durationMinutes,
    passPercent: dto.testConfig.passPercent,
    retryWaitDays: dto.testConfig.cooldownDays,
  },
  nextAttemptAt: dto.nextAttemptAt ?? null,
  inProgress: dto.inProgress ? { attemptId: dto.inProgress.attemptId, targetLevel: dto.inProgress.targetLevel } : null,
  serverTime: dto.serverTime,
});

const toQuestion = (q: Schemas['AssessmentQuestion']): LevelUpQuestion => ({
  questionId: q.questionId,
  kind: q.type === 'fill_blank' ? 'fill_blank' : 'meaning',
  text: q.prompt,
  options: q.options,
});

export const toLevelUpTest = (dto: {
  attemptId: string;
  fromLevel: CefrLevel;
  targetLevel: CefrLevel;
  questions: Schemas['AssessmentQuestion'][];
  deadlineAt: string;
  serverTime: string;
}): LevelUpTest => ({
  attemptId: dto.attemptId,
  fromLevel: dto.fromLevel,
  targetLevel: dto.targetLevel,
  questions: [...dto.questions].sort((a, b) => a.position - b.position).map(toQuestion),
  deadline: dto.deadlineAt,
  serverTime: dto.serverTime,
});

export const toLevelUpResult = (
  dto: {
    attemptId: string;
    fromLevel: CefrLevel;
    targetLevel: CefrLevel;
    score: number;
    correctCount: number;
    totalQuestions: number;
    passed: boolean;
    cefrLevel: CefrLevel;
    nextAttemptAt?: string | null;
  },
  passPercent: number,
): LevelUpResult => ({
  attemptId: dto.attemptId,
  fromLevel: dto.fromLevel,
  targetLevel: dto.targetLevel,
  score: dto.score,
  correctCount: dto.correctCount,
  totalCount: dto.totalQuestions,
  passPercent,
  passed: dto.passed,
  newLevel: dto.cefrLevel,
  nextAttemptAt: dto.nextAttemptAt ?? null,
});

/** `level_up.pass_percent` mặc định (BR-28, như Final Test) khi chưa đọc được cấu hình bài thi. */
export const DEFAULT_LEVEL_UP_PASS_PERCENT = 80;
