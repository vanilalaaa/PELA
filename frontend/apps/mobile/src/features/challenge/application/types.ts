import type { Schemas } from '@pela/api-contract';
import type { IsoDateTime, LocalDate, QuestionType, Uuid } from '../../../domain/types';

/** UC-08/09 Daily/Weekly Challenge. Sinh theo luật, không gọi AI (BR-5); hình dạng theo openapi (`ChallengeSession`). */
export type ChallengeType = 'daily' | 'weekly';
export type ChallengeItemSource = 'due_review' | 'weak' | 'new_vocab';
export type ChallengeStatus = 'not_started' | 'in_progress' | 'completed';

/** Thông tin từ của câu (API-59), để giải thích sau khi trả lời. */
export interface ChallengeWord {
  word: string;
  meaning: string;
  ipa: string | null;
  partOfSpeech: string | null;
  exampleSentence: string | null;
  exampleMeaning: string | null;
}

export interface ChallengeQuestion {
  itemId: Uuid;
  position: number;
  vocabId: Uuid;
  type: QuestionType;
  source: ChallengeItemSource;
  /** `mcq`: từ hoặc nghĩa; `fill_blank`: câu có `___`; `spelling`: nghĩa; `listen_choose`: rỗng. */
  prompt: string;
  options: string[];
  hint: string | null;
  answerLength: number | null;
  audioUrl: string | null;
  /** API-59: server luôn trả; null chỉ có ở bản lưu cũ (trước API-59), khi đó app không báo đúng/sai từng câu. */
  correctAnswer: string | null;
  word: ChallengeWord | null;
}

/** Từ cần ôn lại của phiên: server trả (API-60); phiên cũ hoặc chưa đồng bộ thì tính tạm tại máy. */
export interface ReviewWord {
  word: string;
  meaning: string;
}

export interface ChallengeSession {
  sessionId: Uuid;
  type: ChallengeType;
  challengeDate: LocalDate;
  status: 'in_progress' | 'completed';
  /** 0–5 Daily, 0–6 Weekly (BR-16, BR-17); null khi chưa xong. */
  starsEarned: number | null;
  maxStars: number;
  correctCount: number | null;
  totalCount: number;
  items: ChallengeQuestion[];
  /** Từ cần ôn lại của phiên đã xong: server trả (API-60); bản lưu cũ giữ bản tính tạm. */
  reviewWords?: ReviewWord[];
  /** Phiên do app sinh khi mất mạng (UC-21 A1): server chưa biết phiên này, chỉ nộp được qua `POST /sync/push` kèm payload này. */
  offline?: OfflineSessionPayload;
}

/** `offlineSession` của bản ghi `challenge_answers` trong `POST /sync/push`. */
export type OfflineSessionPayload = NonNullable<Schemas['SyncRecordChallengeAnswers']['payload']['offlineSession']>;

/** Đáp án thô gửi theo lô (BR-23); câu không gửi tính sai. */
export interface ChallengeAnswer {
  itemId: Uuid;
  answer: string;
  answeredAt: IsoDateTime;
}

/** Kết quả do server chấm lại. */
export interface ChallengeResult {
  sessionId: Uuid;
  type: ChallengeType;
  correctCount: number;
  totalCount: number;
  starsEarned: number;
  maxStars: number;
  /** null khi server không trả (409 ALREADY_COMPLETED): màn hình dùng số liệu streak chung. */
  currentStreak: number | null;
  reviewCardsUpdated: number;
  /** Phiên này đã nộp trước đó: số liệu là kết quả đã lưu, không chấm lại. */
  alreadyCompleted: boolean;
  /** API-60; null khi kết quả không đến từ server (409 ALREADY_COMPLETED): màn hình dùng bản tính tạm hoặc bản đã lưu. */
  reviewWords: ReviewWord[] | null;
}

/** Thử thách của hôm nay (server quyết định Daily hay Weekly và ngày Weekly kế tiếp). */
export interface TodayChallengeInfo {
  date: LocalDate;
  type: ChallengeType;
  sessionId: Uuid | null;
  status: ChallengeStatus;
  questionCount: number;
  answeredCount: number;
  starsEarned: number | null;
  maxStars: number;
  nextWeeklyDate: LocalDate;
}

export interface PracticeHub {
  challenge: TodayChallengeInfo;
  dueReviewCount: number;
}
