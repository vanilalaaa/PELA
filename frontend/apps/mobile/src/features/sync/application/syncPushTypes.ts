import type { Schemas } from '@pela/api-contract';

/** `POST /sync/push` (UC-14, ADR 0014): một lô bản ghi outbox; server chấm lại từ dữ liệu thô (BR-23). */
export type SyncPushRecord =
  | Schemas['SyncRecordLessonAnswers']
  | Schemas['SyncRecordChallengeAnswers']
  | Schemas['SyncRecordListeningAnswers']
  | Schemas['SyncRecordWritingDraft']
  | Schemas['SyncRecordWritingDraftDelete']
  | Schemas['SyncRecordAppReport'];
export type SyncRecordKind = SyncPushRecord['kind'];
export type SyncPushResult = Schemas['SyncPushResult'];
export type SyncRecordResult = SyncPushResult['results'][number];
export type SyncRecordOutcome = Schemas['SyncRecordOutcome'];
export type SyncCanonical = SyncPushResult['canonical'];

/** `sync.batch_max` của server; SRS UC-14 gửi theo lô 20–50 bản ghi. */
export const SYNC_PUSH_BATCH_MAX = 50;

export interface SyncPushSource {
  push(deviceId: string, records: SyncPushRecord[], hasMore: boolean): Promise<SyncPushResult>;
}

/** Id thiết bị ổn định (1–100 ký tự): sinh một lần, giữ qua các lần mở app; server dùng làm mốc chống chỉnh lùi giờ (K36). */
export interface DeviceIdStore {
  get(): Promise<string>;
}
