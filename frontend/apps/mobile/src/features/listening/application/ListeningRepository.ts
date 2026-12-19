import type { CefrLevel, ListeningClip, ListeningClipSummary, ListeningResult, ListeningSubmitInput, ListeningTopic } from './types';

/** Cổng ra Listening (UC-11). Chấm điểm và sao do server quyết (BR-16, BR-23, BR-36). */
export interface ListeningRepository {
  /** Chủ đề có bài nghe chơi được ở một cấp (GET /practice/listening/topics?level). */
  listTopics(level: CefrLevel): Promise<ListeningTopic[]>;
  /** Bài của topic + cấp, đúng thứ tự Admin đặt, không gợi ý hay sắp lại (DE-5). */
  listClips(topic: string, level: CefrLevel): Promise<ListeningClipSummary[]>;
  /** 404 CLIP_NOT_FOUND khi bài đã retire hoặc chưa có audio (API-52). */
  getClip(clipId: string): Promise<ListeningClip>;
  /** `sessionId` do client sinh; gửi lại cùng id trả đúng kết quả đã lưu, không cộng sao lần hai. */
  submit(input: ListeningSubmitInput): Promise<ListeningResult>;
}
