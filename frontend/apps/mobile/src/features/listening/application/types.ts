import type { CefrLevel } from '../../../domain/types';

/**
 * UC-11 Listening (SRS 3.2.11, 3.10.2; BR-16, BR-36, BR-37). Hình dạng theo openapi `/practice/listening/*`;
 * trường chờ đặc tả đánh dấu PENDING API-57 (docs/api-requests.md).
 */

/** Dạng câu hỏi (Listening.Answer.Types): chọn từ nghe được, điền từ còn thiếu, hỏi về hội thoại. */
export type ListeningQuestionType = 'choose_heard' | 'fill_blank' | 'dialogue_question';

/** Đáp án thô: chữ cái ứng với vị trí trong `options` (A = phần tử 0). */
export type AnswerLetter = 'A' | 'B' | 'C' | 'D';

export const ANSWER_LETTERS: readonly AnswerLetter[] = ['A', 'B', 'C', 'D'];

export interface ListeningTopic {
  topic: string;
  clipCount: number;
  /** PENDING API-57: số bài đã làm xong ở topic; null = server chưa trả. */
  completedCount: number | null;
  /** PENDING API-57: sao tốt nhất của topic (cao nhất trong các bài); null = chưa làm hoặc server chưa trả. */
  bestStars: number | null;
}

export interface ListeningClipSummary {
  clipId: string;
  title: string;
  orderIndex: number;
  durationSec: number | null;
  questionCount: number;
  /** Sao tốt nhất đã đạt (0–5); null = chưa nghe. */
  bestStars: number | null;
}

export interface ListeningQuestion {
  /** PENDING API-57: chỉ số (từ 0) của câu trong `transcript` làm căn cứ cho đáp án; null = server không trả. */
  evidenceLine: number | null;
  questionId: string;
  type: ListeningQuestionType;
  /** Tiếng Anh nguyên văn từ dữ liệu; câu điền từ có chỗ trống "____". */
  text: string;
  /** Bốn lựa chọn A, B, C, D theo thứ tự; tiếng Anh nguyên văn. */
  options: string[];
  /** PENDING API-57: đáp án đúng, để hiện giải thích ngay sau từng câu (kể cả offline). Server vẫn chấm lại (BR-23). */
  correctAnswer: AnswerLetter | null;
  /** PENDING API-57: giải thích tiếng Việt, hiện dù đúng hay sai (Listening.Answer.Explain). */
  explanation: string | null;
}

export interface ListeningClip {
  clipId: string;
  title: string;
  topic: string;
  cefrLevel: CefrLevel;
  durationSec: number | null;
  /** URL ký tạm; `pending://` hoặc rỗng = audio chưa sẵn sàng (API-52). */
  audioUrl: string;
  audioUrlExpiresAt: string;
  bestStars: number | null;
  questions: ListeningQuestion[];
  /** PENDING API-57: lời thoại (EN + dịch VI) trong chi tiết bài, để xem lại sau mỗi câu đã trả lời; [] = server chưa trả. */
  transcript: ListeningTranscriptLine[];
}

export interface ListeningAnswer {
  questionId: string;
  selectedAnswer: AnswerLetter;
}

/** Đáp án thô của cả bài; `sessionId` do client sinh để gửi lại an toàn (BR-23). */
export interface ListeningSubmitInput {
  sessionId: string;
  clipId: string;
  startedAt?: string;
  answers: ListeningAnswer[];
}

export interface ListeningTranscriptLine {
  speaker: string;
  en: string;
  /** Bản dịch tiếng Việt: chỉ hiện khi bấm và sau khi đã trả lời. */
  vi: string;
}

export interface ListeningQuestionResult {
  questionId: string;
  selectedAnswer: string;
  correctAnswer: string;
  correct: boolean;
  explanation: string;
}

/** Kết quả server chấm lại từ đáp án thô: sao theo BR-16, phần cộng thêm theo BR-36. */
export interface ListeningResult {
  sessionId: string;
  clipId: string;
  correctCount: number;
  totalQuestions: number;
  stars: number;
  previousBest: number;
  starsAdded: number;
  completedAt: string;
  results: ListeningQuestionResult[];
  transcript: ListeningTranscriptLine[];
}

export type { CefrLevel };
