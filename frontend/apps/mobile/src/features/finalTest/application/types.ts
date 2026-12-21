import type { IsoDateTime, QuestionType } from '../../../domain/types';

/** Bài nên ôn sau khi trượt (UC-07 bước 4): bài chứa nhiều từ sai nhất trước. */
export interface RecommendedLesson {
  lessonId: string;
  order: number;
  missedCount: number;
}

/**
 * UC-07 Final Test của Topic (SRS 4.1.9, 4.1.10; BR-20). Số lượt, ngưỡng đạt, số sao mở khoá đều do server trả
 * (MNT-3); mỗi chu kỳ mở khoá chỉ có 1 lượt nên không hard-code 3.
 */
export interface FinalTestStatus {
  topicId: string;
  topicName: string;
  topicOrder: number;
  questionCount: number;
  /** Ngưỡng đạt (%), 80 theo BR-20. */
  passPercent: number;
  unlockCycle: number;
  attemptsUsed: number;
  attemptsAllowed: number;
  /** Khóa thật: `final_test_failed` hoặc lý do chưa biết. `lessons_incomplete` KHÔNG tính (đó là chưa mở). */
  locked: boolean;
  /** Lý do khóa server trả; `final_test_failed` = trượt hết lượt (BR-20), `lessons_incomplete` = chưa mở, lý do khác hiện câu chung. null khi không khóa. */
  lockReason: string | null;
  /** Sao kiếm thêm từ khi bị khoá / số sao cần để mở (AS-5). */
  starsEarnedSinceLock: number;
  starsRequiredToUnlock: number;
  passed: boolean;
  /** Bài nên ôn từ lượt trượt gần nhất (rỗng nếu chưa trượt). */
  recommendedLessons: RecommendedLesson[];
}

/** Câu Final Test: không kèm đáp án (server chấm, BR-23). */
export interface FinalTestQuestion {
  questionId: string;
  vocabId: string;
  type: QuestionType;
  prompt: string;
  options: string[];
  audioUrl: string | null;
  hint: string | null;
  /** Ghép chữ: số ô (độ dài từ). */
  answerLength: number | null;
}

/** Lượt thi do server cấp. Gọi start khi đang có lượt dở thì server trả lại đúng lượt và bộ câu đó (API-10). */
export interface FinalTestPaper {
  attemptId: string;
  topicId: string;
  questions: FinalTestQuestion[];
}

export interface FinalTestAnswer {
  questionId: string;
  answer: string;
  answeredAt: IsoDateTime;
}

export interface FinalTestSubmitInput {
  attemptId: string;
  topicId: string;
  answers: FinalTestAnswer[];
}

export interface FinalTestResult {
  attemptId: string;
  topicId: string;
  attemptNumber: number;
  /** 0–100. */
  score: number;
  correctCount: number;
  totalCount: number;
  passed: boolean;
  attemptedAt: IsoDateTime;
  /** Trạng thái sau lượt này (lượt còn, khoá, sao mở khoá). */
  status: FinalTestStatus;
  recommendedLessons: RecommendedLesson[];
  /** Topic kế tiếp vừa mở (đạt); null nếu không có. */
  unlockedTopic: { topicId: string; name: string; order: number } | null;
  /** Số từ của chủ đề vừa chuyển vào ôn tập hằng ngày (đạt, BR-20). */
  wordsAddedToReview: number;
}

export const FINAL_TEST_CONFLICT = 'FINAL_TEST_CONFLICT';
