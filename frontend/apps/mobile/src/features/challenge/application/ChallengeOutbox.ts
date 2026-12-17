import type { ChallengeSubmission } from './challengeSession';

/** Hàng chờ nộp bài Thử thách, riêng cho từng người dùng. Thay bằng bảng `outbox` khi làm đồng bộ (U5b). */
export interface ChallengeOutbox {
  list(userId: string): Promise<ChallengeSubmission[]>;
  replace(userId: string, items: ChallengeSubmission[]): Promise<void>;
}
