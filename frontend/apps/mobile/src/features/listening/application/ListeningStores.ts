import type { CefrLevel, ListeningClip, ListeningClipSummary, ListeningResult, ListeningSubmitInput, ListeningTopic } from './types';

/** Dữ liệu đã tải, lưu trên máy để xem và nghe offline. Theo tài khoản; giá trị đọc ra chưa kiểm khuôn (`unknown`). */
export interface ListeningContentCache {
  loadTopics(userId: string, level: CefrLevel): Promise<unknown>;
  saveTopics(userId: string, level: CefrLevel, topics: ListeningTopic[]): Promise<void>;
  loadClips(userId: string, topic: string, level: CefrLevel): Promise<unknown>;
  saveClips(userId: string, topic: string, level: CefrLevel, clips: ListeningClipSummary[]): Promise<void>;
  loadClip(userId: string, clipId: string): Promise<unknown>;
  saveClip(userId: string, clip: ListeningClip): Promise<void>;
}

/**
 * Hàng đợi nộp đáp án (bảng `outbox`, kind listening_answers theo Bảng 4.5; BR-13): giữ bản chờ tới khi server xác nhận.
 * Kết quả server lưu theo `sessionId` để màn kết quả đọc lại. Gửi lại cùng `sessionId` là an toàn (idempotent).
 */
export interface ListeningOutbox {
  enqueue(userId: string, input: ListeningSubmitInput): Promise<void>;
  pending(userId: string): Promise<ListeningSubmitInput[]>;
  markSynced(userId: string, sessionId: string, result: ListeningResult): Promise<void>;
  markFailed(userId: string, sessionId: string, message: string): Promise<void>;
  /** Server từ chối vĩnh viễn (sync push): bỏ bản ghi khỏi hàng đợi. */
  discard(userId: string, sessionId: string): Promise<void>;
  result(userId: string, sessionId: string): Promise<ListeningResult | null>;
}
