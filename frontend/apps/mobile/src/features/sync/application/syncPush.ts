import type { OutboxFate } from '../../../core/application/outboxFate';
import {
  SYNC_PUSH_BATCH_MAX,
  type DeviceIdStore,
  type SyncCanonical,
  type SyncPushRecord,
  type SyncPushResult,
  type SyncPushSource,
  type SyncRecordResult,
} from './syncPushTypes';

/**
 * Gửi outbox qua `POST /sync/push` (UC-14, BR-13, ADR 0014). Không bao giờ xóa bản ghi khi chưa có kết quả của chính nó:
 * - `accepted`, `duplicate`, `conflict`: đã ghi trên server → `done` (tính năng ghi kết quả chuẩn rồi bỏ khỏi hàng đợi).
 * - `rejected` có `retryable`: giữ lại, lần sau gửi lại → `retry`.
 * - `rejected` không `retryable`: báo cho người học rồi bỏ khỏi hàng đợi → `drop`.
 * - Server không trả kết quả cho bản ghi (thiếu trong `results`), mất phản hồi, lỗi mạng hay 5xx: giữ nguyên, lần sau gửi lại
 *   cả lô (server chống trùng theo id).
 * - 422 cả lô: chia nhỏ lô để cô lập bản ghi gây lỗi (`MAX_BATCH_SPLITS`).
 */

export type RecordFate = OutboxFate;

export function fateOf(result: SyncRecordResult | undefined): RecordFate {
  if (!result) return { kind: 'unanswered' };
  if (result.status !== 'rejected') return { kind: 'done', status: result.status, outcome: result.outcome ?? null };
  const error = result.error;
  // Server luôn kèm error khi rejected; thiếu thì coi là lỗi tạm để không mất bản ghi.
  if (!error || error.retryable) return { kind: 'retry', code: error?.code ?? 'UNKNOWN' };
  return { kind: 'drop', code: error.code, details: error.details ?? null };
}

/** Chia theo thứ tự tạo thành các lô tối đa `max`; luôn có ít nhất một lô (lô rỗng để server ghi mốc "đã gửi hết"). */
export function splitBatches<T>(records: readonly T[], max = SYNC_PUSH_BATCH_MAX): { records: T[]; hasMore: boolean }[] {
  if (records.length === 0) return [{ records: [], hasMore: false }];
  const out: { records: T[]; hasMore: boolean }[] = [];
  for (let i = 0; i < records.length; i += max) out.push({ records: records.slice(i, i + max), hasMore: i + max < records.length });
  return out;
}

export interface SyncOutbox {
  /** Bản ghi còn phải gửi của người học, theo thứ tự tạo (`record.id` = id dòng outbox). */
  pending(userId: string): Promise<SyncPushRecord[]>;
  /** Ghi số phận của một bản ghi (tính năng tương ứng tự cập nhật kết quả, thông báo, xóa hay giữ). */
  settle(userId: string, record: SyncPushRecord, fate: RecordFate): Promise<void>;
}

export interface SyncPushDeps {
  source: SyncPushSource;
  outbox: SyncOutbox;
  deviceId: DeviceIdStore;
  /**
   * Người học `userId` còn là người đang đăng nhập (token hiện tại là của họ). Kiểm trước khi đọc outbox và trước mỗi lô: đổi
   * tài khoản giữa chừng thì dừng, bản ghi của người trước ở lại máy chờ đúng người đó đăng nhập lại, không bao giờ gửi bằng
   * token của người khác.
   */
  isCurrentUser?: (userId: string) => boolean;
}

/** Tài khoản đổi trong lúc gửi: dừng lần đồng bộ, không gửi gì thêm. */
export class SyncUserChangedError extends Error {
  constructor() {
    super('SYNC_USER_CHANGED');
    this.name = 'SyncUserChangedError';
  }
}

export interface SyncPushOutcome {
  batches: number;
  done: number;
  retry: number;
  drop: number;
  /** Tổng chuẩn của lô cuối (BR-23); null khi không lô nào có phản hồi. */
  canonical: SyncCanonical | null;
}

/**
 * 422 cả lô (một bản ghi sai khuôn làm server từ chối cả lô): chia đôi lô và gửi lại từng nửa để cô lập bản ghi gây lỗi; còn
 * một bản ghi mà vẫn 422 thì bản đó là `drop` (báo người học), phần còn lại gửi tiếp. Mỗi lần đồng bộ chia tối đa bấy nhiêu
 * lần (đủ cô lập vài bản ghi lỗi trong lô 50); hết lượt thì ném 422, mọi bản ghi chưa có kết quả còn nguyên chờ lần sau.
 */
export const MAX_BATCH_SPLITS = 16;

const isBatchRejection = (e: unknown) => (e as { status?: unknown } | null)?.status === 422;

export async function pushOutbox(deps: SyncPushDeps, userId: string, max = SYNC_PUSH_BATCH_MAX): Promise<SyncPushOutcome> {
  const ensureUser = () => {
    if (deps.isCurrentUser && !deps.isCurrentUser(userId)) throw new SyncUserChangedError();
  };
  ensureUser();
  const deviceId = await deps.deviceId.get();
  const records = await deps.outbox.pending(userId);
  const out: SyncPushOutcome = { batches: 0, done: 0, retry: 0, drop: 0, canonical: null };
  let splitsLeft = MAX_BATCH_SPLITS;

  const settle = async (record: SyncPushRecord, fate: RecordFate) => {
    if (fate.kind === 'done') out.done += 1;
    else if (fate.kind === 'drop') out.drop += 1;
    else out.retry += 1;
    // Ghi số phận lỗi thì bản ghi vẫn còn trong outbox; lần sau gửi lại, server trả duplicate.
    await deps.outbox.settle(userId, record, fate).catch(() => undefined);
  };

  const send = async (batch: SyncPushRecord[], hasMore: boolean): Promise<void> => {
    ensureUser();
    let res: SyncPushResult;
    try {
      // Lô trước còn bản ghi phải gửi lại thì outbox chưa hết: không để server ghi mốc "đã gửi hết" (K36).
      res = await deps.source.push(deviceId, batch, hasMore || out.retry > 0);
    } catch (e) {
      // Lỗi khác (mạng, 5xx, 401…): ném ra, mọi bản ghi chưa có kết quả còn nguyên trong outbox.
      if (!isBatchRejection(e) || batch.length === 0) throw e;
      if (batch.length === 1) {
        const { code, details } = e as { code?: string; details?: unknown };
        return settle(batch[0]!, { kind: 'drop', code: code ?? 'VALIDATION_FAILED', details: details ?? null });
      }
      if (splitsLeft <= 0) throw e;
      splitsLeft -= 1;
      const half = Math.ceil(batch.length / 2);
      await send(batch.slice(0, half), true);
      return send(batch.slice(half), hasMore);
    }
    out.batches += 1;
    out.canonical = res.canonical;
    const byId = new Map(res.results.map((r) => [r.id, r]));
    for (const record of batch) await settle(record, fateOf(byId.get(record.id)));
  };

  for (const batch of splitBatches(records, max)) await send(batch.records, batch.hasMore);
  return out;
}
