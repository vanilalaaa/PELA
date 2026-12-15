import { canStartPlay, replaysLeft, REPLAYS_PER_QUESTION, type PlaybackRate } from './playback';
import type { AnswerLetter, ListeningClip, ListeningQuestion, ListeningSubmitInput } from './types';
import { ANSWER_LETTERS } from './types';

/**
 * Phiên làm một bài nghe (UC-11): trả lời lần lượt từng câu, mỗi câu khóa đáp án rồi hiện giải thích (dù đúng hay sai), bộ
 * đếm nghe lại tính theo câu. Thuần logic, không biết React hay trình phát. Chỉ gửi đáp án thô; điểm và sao do server
 * tính (BR-23), phần tính tại máy chỉ là kết quả tạm khi chưa có mạng.
 */
export interface ListeningSessionState {
  sessionId: string;
  clipId: string;
  startedAt: string;
  /** Chỉ số câu đang làm (từ 0). */
  index: number;
  /** Đáp án đã khóa theo câu (sau khi bấm Kiểm tra). */
  answers: Record<string, AnswerLetter>;
  /** Lựa chọn đang chọn, còn đổi được cho tới khi bấm Kiểm tra. */
  choices: Record<string, AnswerLetter>;
  /** Số lần đã phát từ đầu của từng câu (lần đầu không tính nghe lại). */
  plays: Record<string, number>;
  rate: PlaybackRate;
}

export function startSession(sessionId: string, clip: ListeningClip, startedAt: string): ListeningSessionState {
  return { sessionId, clipId: clip.clipId, startedAt, index: 0, answers: {}, choices: {}, plays: {}, rate: 1 };
}

export const currentQuestion = (state: ListeningSessionState, clip: ListeningClip): ListeningQuestion | null =>
  clip.questions[state.index] ?? null;

export const isLastQuestion = (state: ListeningSessionState, clip: ListeningClip): boolean => state.index >= clip.questions.length - 1;

export const isAnswered = (state: ListeningSessionState, question: ListeningQuestion): boolean => state.answers[question.questionId] !== undefined;

/** Bài có đáp án đúng cho mọi câu (API-57) thì giải thích hiện ngay sau từng câu, kể cả offline. */
export const hasAnswerKey = (clip: ListeningClip): boolean =>
  clip.questions.length > 0 && clip.questions.every((q) => q.correctAnswer !== null && q.explanation !== null);

export function setRate(state: ListeningSessionState, rate: PlaybackRate): ListeningSessionState {
  return state.rate === rate ? state : { ...state, rate };
}

/** Ghi một lần phát từ đầu cho câu hiện tại; hết lượt nghe lại thì giữ nguyên. */
export function registerPlay(state: ListeningSessionState, clip: ListeningClip, max: number = REPLAYS_PER_QUESTION): ListeningSessionState {
  const q = currentQuestion(state, clip);
  if (!q) return state;
  const plays = state.plays[q.questionId] ?? 0;
  if (!canStartPlay(plays, max)) return state;
  return { ...state, plays: { ...state.plays, [q.questionId]: plays + 1 } };
}

export const canPlayCurrent = (state: ListeningSessionState, clip: ListeningClip, max: number = REPLAYS_PER_QUESTION): boolean => {
  const q = currentQuestion(state, clip);
  return !!q && canStartPlay(state.plays[q.questionId] ?? 0, max);
};

export const replaysLeftCurrent = (state: ListeningSessionState, clip: ListeningClip, max: number = REPLAYS_PER_QUESTION): number => {
  const q = currentQuestion(state, clip);
  return q ? replaysLeft(state.plays[q.questionId] ?? 0, max) : max;
};

/** Chọn (hoặc đổi) lựa chọn của câu hiện tại; câu đã kiểm tra thì bỏ qua. */
export function chooseOption(state: ListeningSessionState, clip: ListeningClip, letter: AnswerLetter): ListeningSessionState {
  const q = currentQuestion(state, clip);
  if (!q || isAnswered(state, q)) return state;
  if (ANSWER_LETTERS.indexOf(letter) >= q.options.length) return state;
  return { ...state, choices: { ...state.choices, [q.questionId]: letter } };
}

export const currentChoice = (state: ListeningSessionState, clip: ListeningClip): AnswerLetter | undefined => {
  const q = currentQuestion(state, clip);
  return q ? (state.answers[q.questionId] ?? state.choices[q.questionId]) : undefined;
};

/** Bấm Kiểm tra: khóa lựa chọn hiện tại thành đáp án. Chưa chọn thì bỏ qua. */
export function checkAnswer(state: ListeningSessionState, clip: ListeningClip): ListeningSessionState {
  const q = currentQuestion(state, clip);
  const choice = q ? state.choices[q.questionId] : undefined;
  if (!q || !choice || isAnswered(state, q)) return state;
  return { ...state, answers: { ...state.answers, [q.questionId]: choice } };
}

/** Khóa đáp án câu hiện tại. Câu đã trả lời hoặc chữ cái không có trong lựa chọn thì bỏ qua. */
export function selectAnswer(state: ListeningSessionState, clip: ListeningClip, letter: AnswerLetter): ListeningSessionState {
  const q = currentQuestion(state, clip);
  if (!q || isAnswered(state, q)) return state;
  if (ANSWER_LETTERS.indexOf(letter) >= q.options.length) return state;
  return { ...state, answers: { ...state.answers, [q.questionId]: letter } };
}

/** Sang câu kế; chỉ khi câu hiện tại đã trả lời. Câu cuối thì giữ nguyên (màn chuyển sang nộp). */
export function nextQuestion(state: ListeningSessionState, clip: ListeningClip): ListeningSessionState {
  const q = currentQuestion(state, clip);
  if (!q || !isAnswered(state, q) || isLastQuestion(state, clip)) return state;
  return { ...state, index: state.index + 1 };
}

export const isComplete = (state: ListeningSessionState, clip: ListeningClip): boolean =>
  clip.questions.length > 0 && clip.questions.every((q) => isAnswered(state, q));

/** Trạng thái một lựa chọn: khớp các frame Figma 38 (chọn A–D), đúng, sai. */
export type OptionState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dimmed';

export interface QuestionFeedback {
  correct: boolean;
  correctAnswer: AnswerLetter;
  /** Tiếng Việt, từ dữ liệu. */
  explanation: string;
}

/** Giải thích sau khi trả lời (Listening.Answer.Explain); null khi chưa trả lời hoặc server chưa gửi đáp án (API-57). */
export function feedbackFor(question: ListeningQuestion, selected: AnswerLetter | undefined): QuestionFeedback | null {
  if (!selected || question.correctAnswer === null || question.explanation === null) return null;
  return { correct: selected === question.correctAnswer, correctAnswer: question.correctAnswer, explanation: question.explanation };
}

/** `checked=false`: mới chọn, chưa bấm Kiểm tra (chỉ tô lựa chọn, chưa lộ đúng sai). */
export function optionStates(question: ListeningQuestion, selected: AnswerLetter | undefined, checked = true): OptionState[] {
  const feedback = checked ? feedbackFor(question, selected) : null;
  return ANSWER_LETTERS.slice(0, question.options.length).map((letter): OptionState => {
    if (!selected) return 'idle';
    if (!checked) return letter === selected ? 'selected' : 'idle';
    if (feedback) {
      if (letter === feedback.correctAnswer) return 'correct';
      return letter === selected ? 'wrong' : 'dimmed';
    }
    return letter === selected ? 'selected' : 'dimmed';
  });
}

/** Đáp án thô của cả bài theo thứ tự câu (không gửi điểm hay sao, BR-23). */
export function toSubmitInput(state: ListeningSessionState, clip: ListeningClip): ListeningSubmitInput | null {
  if (!isComplete(state, clip)) return null;
  return {
    sessionId: state.sessionId,
    clipId: state.clipId,
    startedAt: state.startedAt,
    answers: clip.questions.map((q) => ({ questionId: q.questionId, selectedAnswer: state.answers[q.questionId]! })),
  };
}

/** Số câu đúng tính tại máy (kết quả tạm khi chưa có mạng); null khi thiếu đáp án đúng. Sao do server tính. */
export function provisionalScore(clip: ListeningClip, answers: ListeningSubmitInput['answers']): { correct: number; total: number } | null {
  if (!hasAnswerKey(clip)) return null;
  const byId = new Map(answers.map((a) => [a.questionId, a.selectedAnswer]));
  return { correct: clip.questions.filter((q) => byId.get(q.questionId) === q.correctAnswer).length, total: clip.questions.length };
}
