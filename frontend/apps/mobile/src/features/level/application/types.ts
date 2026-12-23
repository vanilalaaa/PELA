import type { CefrLevel, IsoDateTime } from '../../../domain/types';

/** UC-25 đổi cấp (SRS 4.1.2 Level progress, 4.1.27 Level-up attempt; BR-28, AS-12). Khuôn đề xuất ở API-18. */
export interface LevelOption {
  cefrLevel: CefrLevel;
  /** Lên cấp cần Level-Up Test; xuống cấp áp dụng ngay (BR-28). */
  direction: 'up' | 'down';
}

/** Cấu hình bài thi do Admin chỉnh (AS-12). Lấy từ server, không hard-code (MNT-3). */
export interface LevelUpTestConfig {
  questionCount: number;
  durationMinutes: number;
  passPercent: number;
  retryWaitDays: number;
}

export interface LevelOverview {
  currentLevel: CefrLevel;
  options: LevelOption[];
  testConfig: LevelUpTestConfig;
  /** Sau lượt trượt: thời điểm được thi lại (BR-28); null = thi được ngay. */
  nextAttemptAt: IsoDateTime | null;
  /** Lượt đang làm dở (tối đa 1 lượt) và cấp đích của lượt đó. */
  inProgress: { attemptId: string; targetLevel: CefrLevel } | null;
  /** Giờ server lúc trả (so `nextAttemptAt` không phụ thuộc giờ máy). */
  serverTime: IsoDateTime;
}

/** Câu Level-Up: sinh theo luật từ từ vựng các Topic đã phát hành của cấp đích (AS-12); không kèm đáp án. */
export interface LevelUpQuestion {
  questionId: string;
  /** `fill_blank`: `text` có `___`; `meaning`: `text` là từ tiếng Anh, chọn nghĩa. */
  kind: 'fill_blank' | 'meaning';
  text: string;
  options: string[];
}

/** Lượt thi do server cấp; start khi đang có lượt dở trả lại đúng lượt đó. */
export interface LevelUpTest {
  attemptId: string;
  fromLevel: CefrLevel;
  targetLevel: CefrLevel;
  questions: LevelUpQuestion[];
  deadline: IsoDateTime;
  serverTime: IsoDateTime;
}

export interface LevelUpAnswer {
  questionId: string;
  answer: string;
}

/** Server chấm (BR-23); đạt thì đổi cấp ngay, các cấp ở giữa tính là đã hoàn thành (BR-28). */
export interface LevelUpResult {
  attemptId: string;
  fromLevel: CefrLevel;
  targetLevel: CefrLevel;
  score: number;
  correctCount: number;
  totalCount: number;
  passPercent: number;
  passed: boolean;
  newLevel: CefrLevel;
  nextAttemptAt: IsoDateTime | null;
}

/** Đang trong thời gian chờ sau lượt trượt (409, `details.nextAttemptAt`). */
export const COOLDOWN_ACTIVE = 'COOLDOWN_ACTIVE';
/** Đang làm dở bài lên cấp khác (409, `details {attemptId, targetLevel}`, có thể không có). */
export const LEVEL_UP_CONFLICT = 'LEVEL_UP_CONFLICT';
/** Lượt bắt đầu cùng lúc ở thiết bị khác vừa đóng (409, không có details): gọi lại là được. */
export const LEVEL_UP_RETRY = 'LEVEL_UP_RETRY';
/** Cấp đích chưa đủ nội dung để ra đề (503, `details.targetLevel`). */
export const LEVEL_UP_UNAVAILABLE = 'LEVEL_UP_UNAVAILABLE';
/** Cấp đích không còn cao hơn cấp hiện tại (422), vd. cấp vừa đổi ở thiết bị khác. */
export const INVALID_TARGET_LEVEL = 'INVALID_TARGET_LEVEL';
