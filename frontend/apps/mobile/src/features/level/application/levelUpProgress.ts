import type { LevelUpAnswer, LevelUpTest } from './types';

/** Lượt Level-Up đang làm trên máy: không quay lại câu trước (UC-25 bước 4), giữ khi thoát / tắt app. */
export interface LevelUpProgress {
  version: 1;
  test: LevelUpTest;
  /** Độ lệch server − thiết bị lúc nhận lượt. */
  offsetMs: number;
  index: number;
  /** questionId → chỉ số phương án. */
  answers: Record<string, number>;
}

export const newLevelUpProgress = (test: LevelUpTest, offsetMs: number): LevelUpProgress => ({ version: 1, test, offsetMs, index: 0, answers: {} });

export const currentQuestion = (p: LevelUpProgress) => p.test.questions[p.index] ?? null;
export const isLast = (p: LevelUpProgress) => p.index >= p.test.questions.length - 1;

export function choose(p: LevelUpProgress, optionIndex: number): LevelUpProgress {
  const q = currentQuestion(p);
  if (!q || optionIndex < 0 || optionIndex >= q.options.length) return p;
  return { ...p, answers: { ...p.answers, [q.questionId]: optionIndex } };
}

export function next(p: LevelUpProgress): LevelUpProgress {
  const q = currentQuestion(p);
  if (!q || p.answers[q.questionId] === undefined || isLast(p)) return p;
  return { ...p, index: p.index + 1 };
}

/** Câu chưa làm (hết giờ) không gửi; server tính sai (E2). */
export function toSubmitAnswers(p: LevelUpProgress): LevelUpAnswer[] {
  return p.test.questions.flatMap((q) => {
    const i = p.answers[q.questionId];
    const a = i === undefined ? undefined : q.options[i];
    return a === undefined ? [] : [{ questionId: q.questionId, answer: a }];
  });
}

/** Gộp với lượt server trả khi start: cùng attempt thì giữ đáp án và vị trí. */
export function mergeWithServer(local: LevelUpProgress | null, test: LevelUpTest, offsetMs: number): LevelUpProgress {
  return local && local.test.attemptId === test.attemptId ? { ...local, test } : newLevelUpProgress(test, offsetMs);
}

export function parseLevelUpProgress(raw: unknown): LevelUpProgress | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<LevelUpProgress>;
  if (p.version !== 1 || !p.test || !Array.isArray(p.test.questions) || typeof p.offsetMs !== 'number') return null;
  if (typeof p.index !== 'number' || p.index < 0 || p.index >= p.test.questions.length || typeof p.answers !== 'object') return null;
  return p as LevelUpProgress;
}
