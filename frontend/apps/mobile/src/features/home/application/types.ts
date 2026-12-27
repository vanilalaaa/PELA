import type { CefrLevel } from '../../../domain/types';

/**
 * 16 Home (SRS 4.2.3, USE-2). Mọi số do server tính (BR-23); app chỉ hiển thị. Khuôn dữ liệu đề xuất
 * ở API-23 (docs/api-requests.md).
 */
export interface Ratio {
  done: number;
  total: number;
}

export type SkillKey = 'vocabulary' | 'listening' | 'writing';

/**
 * Tiến độ từng kỹ năng ở cấp hiện tại (`GET /home/summary`); thiếu = cấp chưa có nội dung kỹ năng đó (ẩn, SRS 4.2.3).
 * Tiến độ tổng quan nằm riêng ở `HomeSummary.overall` (API-79).
 */
export interface SkillProgress {
  vocabulary?: Ratio;
  listening?: Ratio;
  writing?: Ratio;
}

export interface ContinueLesson {
  topicId: string;
  topicName: string;
  topicOrder: number;
  lessonId: string;
  lessonOrder: number;
  lessonCount: number;
}

export type ChallengeType = 'daily' | 'weekly';
export type ChallengeStatus = 'not_started' | 'in_progress' | 'completed';

/** Thử thách hôm nay: Daily, riêng Chủ nhật là Weekly (UC-08, UC-09). */
export interface TodayChallenge {
  type: ChallengeType;
  /** Ngày của phiên (YYYY-MM-DD); ảnh chụp lưu trước GAP-152 không có. */
  date?: string | null;
  /** Phiên của server; null khi server chưa tạo phiên (vd. phiên sinh offline chưa nộp). */
  sessionId?: string | null;
  status: ChallengeStatus;
  questionCount: number;
  answeredCount: number;
  /** null khi chưa xong. */
  starsEarned: number | null;
  /** 5 daily, 6 weekly (BR-16, BR-17) — lấy từ server. */
  maxStars: number;
  /** Chỉ có trên máy: đã làm xong, bài đang chờ gửi (GAP-152). */
  queued?: boolean;
}

export interface HomeSummary {
  cefrLevel: CefrLevel;
  starTotal: number;
  currentStreak: number;
  /**
   * Tiến độ tổng quan (SRS 4.2.3, API-79): Topic đã hoàn thành ÷ Topic của cấp hiện tại, đúng như server trả. null khi cấp
   * chưa có Topic hoặc ảnh chụp cũ chưa có trường này (ẩn vòng tiến độ).
   */
  overall: Ratio | null;
  skills: SkillProgress;
  /** Thẻ SM-2 đến hạn ôn hôm nay. */
  dueReviewCount: number;
  continueLesson: ContinueLesson | null;
  /** null khi hôm nay chưa có thử thách (openapi: `challenge` không bắt buộc). */
  challenge: TodayChallenge | null;
}
