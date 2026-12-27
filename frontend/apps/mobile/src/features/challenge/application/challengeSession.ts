import { gradeItemAnswer } from '@pela/domain';
import type { OfflineSessionPayload, ChallengeAnswer, ChallengeQuestion, ChallengeSession, ChallengeType, ReviewWord } from './types';

/** Tiến độ đang làm, lưu trên máy để thoát giữa chừng rồi làm tiếp. */
export interface ChallengeProgress {
  sessionId: string;
  answers: ChallengeAnswer[];
}

/** Câu đầu tiên chưa trả lời; null = đã trả lời hết. Mỗi câu chỉ làm một lần, không quay lại. */
export function currentQuestion(session: ChallengeSession, answers: readonly ChallengeAnswer[]): ChallengeQuestion | null {
  const done = new Set(answers.map((a) => a.itemId));
  return session.items.find((i) => !done.has(i.itemId)) ?? null;
}

/**
 * Chấm tạm trên máy để hiện đúng/sai (API-59); server vẫn chấm lại từ đáp án thô (BR-23).
 * Luật chấm là `gradeItemAnswer` của @pela/domain (dùng chung với server): app chỉ đưa đáp án chuẩn do server trả vào
 * đúng chỗ luật đọc. null = server không trả đáp án.
 */
export function judge(item: ChallengeQuestion, answer: string): boolean | null {
  const expected = item.correctAnswer;
  if (expected === null) return null;
  const vocab = { vocabId: item.vocabId, word: expected, meaning: expected, exampleSentence: null, audioUrl: null, topic: null, cefrLevel: null };
  const direction = item.type === 'mcq' ? (mcqDirection(item) === 'toWord' ? 'meaning_to_word' : 'word_to_meaning') : null;
  return gradeItemAnswer({ type: item.type, direction, options: item.options }, vocab, answer);
}

/** Số ô của câu ghép chữ. */
export const slotCount = (item: ChallengeQuestion) => item.answerLength ?? item.correctAnswer?.length ?? item.options.length;

/** Chiều hỏi của câu trắc nghiệm, suy từ đề và thông tin từ; không đủ thông tin thì null (dùng tiêu đề chung). */
export function mcqDirection(item: ChallengeQuestion): 'toMeaning' | 'toWord' | null {
  if (!item.word) return null;
  return item.prompt.toLowerCase() === item.word.word.toLowerCase() ? 'toMeaning' : 'toWord';
}

/** Không có thẻ đến hạn trong phiên (BR-5: phiên gồm thẻ yếu và từ mới). */
export const hasNoDueCards = (session: ChallengeSession) => !session.items.some((i) => i.source === 'due_review');

export type ChallengeOpenError = 'offline' | 'network' | 'unknown' | 'noContent' | 'weeklyToday' | 'weeklyNotToday' | 'onboarding';

const CODES: Record<string, ChallengeOpenError> = {
  NO_CHALLENGE_CONTENT: 'noContent',
  WEEKLY_TODAY: 'weeklyToday',
  WEEKLY_NOT_TODAY: 'weeklyNotToday',
  ONBOARDING_INCOMPLETE: 'onboarding',
};

export function toOpenError(e: unknown, online: boolean): ChallengeOpenError {
  const { code, status } = (e ?? {}) as { code?: string; status?: number };
  if (code && CODES[code]) return CODES[code]!;
  if (!online) return 'offline';
  return status === 0 ? 'network' : 'unknown';
}

/** Ngày theo máy, dạng YYYY-MM-DD. */
export function localDay(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function parseChallengeSession(raw: unknown): ChallengeSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<ChallengeSession>;
  return typeof s.sessionId === 'string' && typeof s.challengeDate === 'string' && Array.isArray(s.items) ? (s as ChallengeSession) : null;
}

export function parseChallengeProgress(raw: unknown): ChallengeProgress | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<ChallengeProgress>;
  return typeof p.sessionId === 'string' && Array.isArray(p.answers) ? (p as ChallengeProgress) : null;
}

/** Bài đã làm xong, chờ gửi server (mất mạng hoặc server lỗi). Gửi lại cùng `sessionId` là an toàn. */
export interface ChallengeSubmission {
  sessionId: string;
  answers: ChallengeAnswer[];
  /** Có khi phiên do app sinh lúc offline (UC-21 A1); vắng = phiên lấy từ server. */
  offlineSession?: OfflineSessionPayload | null;
}

/** Số câu đúng tính tạm tại máy; null khi server không trả đáp án. */
export function provisionalScore(session: ChallengeSession, answers: readonly ChallengeAnswer[]) {
  if (session.items.some((i) => i.correctAnswer === null)) return null;
  const given = new Map(answers.map((a) => [a.itemId, a.answer]));
  return { correct: session.items.filter((i) => judge(i, given.get(i.itemId) ?? '') === true).length, total: session.totalCount };
}

/** Từ cần ôn lại: các câu đã trả lời sai (tính tạm), mỗi từ một lần. */
export function wordsToReview(session: ChallengeSession, answers: readonly ChallengeAnswer[]): ReviewWord[] {
  const given = new Map(answers.map((a) => [a.itemId, a.answer]));
  const words = new Map<string, ReviewWord>();
  for (const item of session.items) {
    const answer = given.get(item.itemId);
    if (answer === undefined || !item.word || judge(item, answer) !== false) continue;
    words.set(item.vocabId, { word: item.word.word, meaning: item.word.meaning });
  }
  return [...words.values()];
}

/** Bản lưu dùng được khi mất mạng: đúng loại và đúng ngày hôm nay. */
export const isResumable = (session: ChallengeSession | null, type: ChallengeType, today: string): session is ChallengeSession =>
  session !== null && session.type === type && session.challengeDate === today;
