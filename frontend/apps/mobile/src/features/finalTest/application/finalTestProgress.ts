import type { FinalTestAnswer, FinalTestPaper } from './types';

/** Lượt thi đang làm trên máy (giữ khi thoát / tắt app). Không quay lại câu trước. */
export interface FinalTestProgress {
  version: 1;
  paper: FinalTestPaper;
  index: number;
  answers: Record<string, FinalTestAnswer>;
}

export const newProgress = (paper: FinalTestPaper): FinalTestProgress => ({ version: 1, paper, index: 0, answers: {} });

export function answer(p: FinalTestProgress, questionId: string, value: string, at: string): FinalTestProgress {
  return { ...p, answers: { ...p.answers, [questionId]: { questionId, answer: value, answeredAt: at } } };
}

/** Sang câu kế (chỉ khi câu hiện tại đã có đáp án). */
export function next(p: FinalTestProgress): FinalTestProgress {
  const q = p.paper.questions[p.index];
  if (!q || !p.answers[q.questionId]) return p;
  return { ...p, index: Math.min(p.index + 1, p.paper.questions.length - 1) };
}

export const isLast = (p: FinalTestProgress) => p.index >= p.paper.questions.length - 1;

/** Theo thứ tự câu; câu chưa làm bỏ qua (server tính sai). */
export function toSubmitAnswers(p: FinalTestProgress): FinalTestAnswer[] {
  return p.paper.questions.flatMap((q) => (p.answers[q.questionId] ? [p.answers[q.questionId]!] : []));
}

/**
 * Gộp tiến độ trên máy với lượt server trả khi start: cùng `attemptId` thì giữ đáp án và vị trí; khác thì lượt mới.
 */
export function mergeWithServer(local: FinalTestProgress | null, paper: FinalTestPaper): FinalTestProgress {
  return local && local.paper.attemptId === paper.attemptId ? { ...local, paper } : newProgress(paper);
}

export function parseFinalTestProgress(raw: unknown, topicId: string): FinalTestProgress | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<FinalTestProgress>;
  if (p.version !== 1 || !p.paper || p.paper.topicId !== topicId || !Array.isArray(p.paper.questions)) return null;
  if (typeof p.index !== 'number' || p.index < 0 || p.index >= p.paper.questions.length || typeof p.answers !== 'object') return null;
  return p as FinalTestProgress;
}
