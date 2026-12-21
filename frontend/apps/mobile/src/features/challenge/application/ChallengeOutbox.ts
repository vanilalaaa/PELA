import type { ChallengeSubmission } from './challengeSession';

/**
 * Hàng chờ nộp bài Thử thách trên bảng `outbox` (kind `challenge_answers`, BR-13), riêng cho từng người dùng.
 * Mỗi thao tác ghi hoặc xoá đúng một bản ghi (theo `sessionId`), không đọc cả danh sách rồi ghi đè.
 */
export interface ChallengeOutbox {
  /** Ghi bài chờ gửi; cùng `sessionId` thì cập nhật đáp án và chờ gửi lại (không nhân đôi). */
  enqueue(userId: string, submission: ChallengeSubmission): Promise<void>;
  /** Các bài còn phải gửi (không gồm bài bị từ chối), theo thứ tự tạo. */
  pending(userId: string): Promise<ChallengeSubmission[]>;
  /** Server từ chối vĩnh viễn (vd. CHALLENGE_INCOMPLETE): giữ bản ghi kèm mã lỗi, ngừng gửi lại. */
  markRejected(userId: string, sessionId: string, code: string): Promise<void>;
  /** Mã lỗi nếu bài đã bị từ chối; null nếu chưa. */
  rejectedCode(userId: string, sessionId: string): Promise<string | null>;
  /** Bỏ hẳn bản ghi của đúng phiên này (đã đồng bộ hoặc không bao giờ gửi được). */
  remove(userId: string, sessionId: string): Promise<void>;
}
