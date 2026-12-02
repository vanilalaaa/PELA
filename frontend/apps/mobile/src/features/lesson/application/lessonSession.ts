import { starsForSession } from '@pela/domain';
import type { IsoDateTime } from '../../../domain/types';
import type { LessonAnswer, LessonContent, LessonItem, LessonQuestionItem, LessonSubmitInput } from './types';

/** Sai liên tiếp bao nhiêu lần thì hiện đáp án và tính là qua (BR-21). */
export const MAX_WRONG_STREAK = 3;

/**
 * Trạng thái một phiên học (lưu trên máy để học tiếp, Lesson.Practice.Resume). Hàng đợi chứa itemId còn lại,
 * phần tử đầu là mục đang hiển thị.
 */
export interface LessonSessionState {
  version: 1;
  sessionId: string;
  lessonId: string;
  startedAt: IsoDateTime;
  queue: string[];
  /** Câu đã qua (đúng, hoặc bị tính qua sau 3 lần sai). */
  passed: string[];
  /** Kết quả lần thử đầu của từng câu (dùng tính độ chính xác). */
  firstTry: Record<string, boolean>;
  wrongStreak: Record<string, number>;
  attempts: Record<string, number>;
  /** Câu bị tính qua sau 3 lần sai liên tiếp (server tăng error_count). */
  forcedPass: string[];
  answers: LessonAnswer[];
}

export type AnswerOutcome =
  | { kind: 'correct' }
  /** Sai, câu được đưa về cuối hàng. */
  | { kind: 'wrong'; correctAnswer: string; streak: number }
  /** Sai lần thứ 3 liên tiếp: hiện đáp án, tính là qua (FLOW-18). */
  | { kind: 'revealed'; correctAnswer: string };

export function startSession(content: LessonContent, sessionId: string, now: IsoDateTime): LessonSessionState {
  return {
    version: 1,
    sessionId,
    lessonId: content.lessonId,
    startedAt: now,
    queue: content.items.map((i) => i.itemId),
    passed: [],
    firstTry: {},
    wrongStreak: {},
    attempts: {},
    forcedPass: [],
    answers: [],
  };
}

const byId = (content: LessonContent) => new Map(content.items.map((i) => [i.itemId, i] as const));

export function currentItem(state: LessonSessionState, content: LessonContent): LessonItem | null {
  const id = state.queue[0];
  return id ? (byId(content).get(id) ?? null) : null;
}

export function questions(content: LessonContent): LessonQuestionItem[] {
  return content.items.filter((i): i is LessonQuestionItem => i.kind === 'question');
}

/** Gõ tay (điền từ, xếp chữ): bỏ khoảng trắng hai đầu, không phân biệt hoa thường. Chọn đáp án: so nguyên văn. */
export function isCorrect(item: LessonQuestionItem, answer: string): boolean {
  if (item.type === 'fill_blank' || item.type === 'spelling') {
    return answer.trim().toLowerCase() === item.correctAnswer.trim().toLowerCase();
  }
  return answer === item.correctAnswer;
}

/** Thẻ từ mới: xem xong thì sang mục kế. */
export function completeCard(state: LessonSessionState): LessonSessionState {
  return { ...state, queue: state.queue.slice(1) };
}

/** Chấm tạm câu đang hiển thị (BR-21). Ghi đáp án thô; server chấm lại. */
export function answerCurrent(
  state: LessonSessionState,
  content: LessonContent,
  answer: string,
  now: IsoDateTime,
): { state: LessonSessionState; outcome: AnswerOutcome } {
  const item = currentItem(state, content);
  if (!item || item.kind !== 'question') throw new Error('Current item is not a question');
  const id = item.itemId;
  const attemptNo = (state.attempts[id] ?? 0) + 1;
  const ok = isCorrect(item, answer);
  const base: LessonSessionState = {
    ...state,
    attempts: { ...state.attempts, [id]: attemptNo },
    firstTry: id in state.firstTry ? state.firstTry : { ...state.firstTry, [id]: ok },
    answers: [...state.answers, { questionId: id, answer, answeredAt: now, attemptNo }],
  };
  const rest = state.queue.slice(1);
  if (ok) {
    return { state: { ...base, queue: rest, passed: [...state.passed, id], wrongStreak: { ...state.wrongStreak, [id]: 0 } }, outcome: { kind: 'correct' } };
  }
  const streak = (state.wrongStreak[id] ?? 0) + 1;
  if (streak >= MAX_WRONG_STREAK) {
    return {
      state: { ...base, queue: rest, passed: [...state.passed, id], forcedPass: [...state.forcedPass, id], wrongStreak: { ...state.wrongStreak, [id]: streak } },
      outcome: { kind: 'revealed', correctAnswer: item.correctAnswer },
    };
  }
  return {
    state: { ...base, queue: [...rest, id], wrongStreak: { ...state.wrongStreak, [id]: streak } },
    outcome: { kind: 'wrong', correctAnswer: item.correctAnswer, streak },
  };
}

export function isFinished(state: LessonSessionState): boolean {
  return state.queue.length === 0;
}

/** Tiến độ = câu đã qua ÷ tổng số câu (thẻ từ mới không tính). */
export function progress(state: LessonSessionState, content: LessonContent): number {
  const total = questions(content).length;
  return total === 0 ? (isFinished(state) ? 1 : 0) : state.passed.length / total;
}

/** Số câu đúng ngay lần đầu / tổng số câu hỏi (độ chính xác tính sao, API-9). */
export function firstTryScore(state: LessonSessionState, content: LessonContent): { correct: number; total: number } {
  const qs = questions(content);
  return { correct: qs.filter((q) => state.firstTry[q.itemId] === true).length, total: qs.length };
}

/** Sao tạm tính khi chưa có kết quả server (BR-16; ngưỡng từ nội dung bài). */
export function provisionalStars(state: LessonSessionState, content: LessonContent): number {
  const s = firstTryScore(state, content);
  return starsForSession({ kind: 'lesson', correctCount: s.correct, totalCount: s.total }, content.starBands);
}

export function toSubmitInput(state: LessonSessionState, completedAt: IsoDateTime): LessonSubmitInput {
  return { sessionId: state.sessionId, lessonId: state.lessonId, startedAt: state.startedAt, completedAt, answers: state.answers };
}

/** Dữ liệu lưu trên máy: khuôn cũ/hỏng, khác bài, hoặc chứa mục không còn trong nội dung → null. */
export function parseLessonSession(raw: unknown, content: LessonContent): LessonSessionState | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<LessonSessionState>;
  if (s.version !== 1 || s.lessonId !== content.lessonId || typeof s.sessionId !== 'string') return null;
  if (!Array.isArray(s.queue) || !Array.isArray(s.passed) || !Array.isArray(s.answers) || !Array.isArray(s.forcedPass)) return null;
  const ids = byId(content);
  if (!s.queue.every((id) => ids.has(id))) return null;
  return s as LessonSessionState;
}
