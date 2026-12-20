/**
 * Sao và streak của người học ở bản mock: MỘT nguồn (server giả, `fakeServer/learnerStats`). Mock kiểu cũ đọc/ghi qua
 * cổng này để không phải import server giả. Server thật tự làm việc này (BR-23).
 */
export type StarSource = 'lesson' | 'listening' | 'writing' | 'daily_challenge' | 'weekly_challenge';

export interface LearnerTotals {
  starTotal: number;
  currentStreak: number;
}

export interface LearnerStatsPort {
  read(): Promise<LearnerTotals>;
  /** Ghi một phiên học đã xong: sao cộng thêm (đã trừ phần làm lại, BR-36) và ngày học (BR-11). Ghi một lần theo (nguồn, id). */
  record(source: StarSource, sessionId: string, stars: number): Promise<void>;
}
