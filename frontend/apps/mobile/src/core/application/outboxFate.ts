/**
 * Số phận của một bản ghi outbox sau `POST /sync/push` (UC-14, ADR 0014), dùng chung cho mọi tính năng có outbox:
 * - `done`: server đã ghi (accepted, duplicate, hoặc conflict với nháp); `outcome` là giá trị chuẩn để thay giá trị tạm (BR-23).
 * - `retry`: lỗi tạm ở server, giữ lại gửi sau.
 * - `drop`: server từ chối vĩnh viễn; báo người học rồi bỏ khỏi hàng đợi.
 * - `unanswered`: server không trả kết quả cho bản ghi; giữ lại gửi sau.
 */
export interface OutboxOutcome {
  correctCount?: number;
  totalCount?: number;
  starsEarned?: number;
  starsAdded?: number;
  streakCounted?: boolean;
  newBadgeIds?: string[];
  unlockedTopicIds?: string[];
  updatedAt?: string;
}

export type OutboxFate =
  | { kind: 'done'; status: 'accepted' | 'duplicate' | 'conflict'; outcome: OutboxOutcome | null }
  | { kind: 'retry'; code: string }
  | { kind: 'drop'; code: string; details: unknown }
  | { kind: 'unanswered' };
