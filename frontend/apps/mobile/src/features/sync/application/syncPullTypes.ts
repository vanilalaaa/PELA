import type { Schemas } from '@pela/api-contract';

/** Một trang `GET /sync/pull` (UC-14, ADR 0014): áp dụng `changes` và lưu `cursor` trong cùng một transaction. */
export type SyncPullPage = Schemas['SyncPullResult'];
export type SyncChanges = SyncPullPage['changes'];
export type SyncTableName = keyof SyncChanges;
export type SyncConfig = Schemas['SyncConfig'];

/** Đủ 11 bảng theo hợp đồng; bảng không đổi có ba mảng rỗng. */
export const SYNC_TABLES = [
  'vocabulary',
  'topic',
  'lesson',
  'lessonVocab',
  'lessonProgress',
  'topicProgress',
  'reviewCard',
  'listeningClip',
  'writingDraft',
  'streak',
  'userStats',
] as const satisfies readonly SyncTableName[];

/** `limit` mặc định của server; tối đa 1000. */
export const SYNC_PULL_LIMIT = 500;

export interface SyncPullSource {
  /** `since` vắng = lần đầu, kéo toàn bộ. */
  pull(since: string | null, limit?: number): Promise<SyncPullPage>;
}
