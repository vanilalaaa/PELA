import type { StarBands } from '@pela/domain';
import type { IsoDateTime, QuestionType, RawAnswer, Uuid, Vocabulary } from '../../../domain/types';
import type { LessonWordInfo } from './explanation';

/** UC-06 học một Lesson (SRS 4.1.7 Lesson vocab, 4.1.8 Lesson progress). Khuôn đề xuất ở API-9. */
export interface LessonCardItem {
  kind: 'card';
  itemId: Uuid;
  vocab: Vocabulary;
}

/**
 * Câu hỏi của Lesson. Kèm đáp án đúng để app báo đúng/sai ngay cả khi offline (BR-21); server vẫn chấm lại từ
 * đáp án thô (BR-23). `mcq`: `prompt` là từ tiếng Anh, `options` là nghĩa. `listen_choose`: `options` là từ.
 * `fill_blank`: `prompt` là câu chứa `___`, `options` là các từ để chọn. `spelling`: `prompt` là nghĩa, `options`
 * là các chữ cái (đã trộn, có thể thừa chữ).
 */
export interface LessonQuestionItem {
  kind: 'question';
  itemId: Uuid;
  vocabId: Uuid;
  type: QuestionType;
  prompt: string;
  options: string[];
  correctAnswer: string;
  /** Dữ liệu của từ đang hỏi (API-62); app ghép lời giải thích bằng `lessonExplanation`. */
  wordInfo: LessonWordInfo | null;
  /** Câu nghe chọn (listen_choose). */
  audioUrl: string | null;
  /** Gợi ý dưới câu điền từ (vd. nghĩa tiếng Việt). */
  hint: string | null;
}

export type LessonItem = LessonCardItem | LessonQuestionItem;

export interface LessonContent {
  lessonId: Uuid;
  topicId: Uuid;
  topicName: string;
  topicOrder: number;
  /** Thứ tự bài trong Topic và tổng số bài (18 Intro). */
  lessonOrder: number;
  lessonCount: number;
  /** Thứ tự server trả: thẻ từ mới xen câu hỏi (Lesson.Practice.Content). */
  items: LessonItem[];
  /** Từ vựng mà câu hỏi nhắc tới (IPA, loại từ, audio) theo vocabId. */
  vocabulary: Vocabulary[];
  /** Ngưỡng sao (MNT-3), dùng cho sao tạm tính khi offline. */
  starBands: StarBands;
  /** Sao tốt nhất trước đây của bài; null nếu chưa học (BR-36). */
  bestStars: number | null;
}

/** Một lần trả lời (đáp án thô) kèm số thứ tự lần thử của câu đó. */
export interface LessonAnswer extends RawAnswer {
  attemptNo: number;
}

export interface LessonSubmitInput {
  /** Id lượt học do client sinh để gửi lại an toàn. */
  sessionId: Uuid;
  lessonId: Uuid;
  startedAt: IsoDateTime;
  /** Giờ thiết bị; null = server dùng giờ của server (nộp ngay khi có mạng). */
  completedAt: IsoDateTime | null;
  answers: LessonAnswer[];
}

/** Kết quả do server tính lại; làm lại chỉ cộng phần sao tăng thêm (BR-36). */
export interface LessonResult {
  lessonId: Uuid;
  correctCount: number;
  totalCount: number;
  starsEarned: number;
  starsAdded: number;
}
