import type { OutboxFate } from '../../../core/application/outboxFate';
import type { AppReportInput, AppReportReceipt } from './types';
import type { AppReportOutbox } from './AppReportOutbox';

export type ReportOutcome = 'sent' | 'queued';

const OFFLINE_CODES = new Set(['NETWORK_ERROR', 'TIMEOUT']);

/** Lỗi tạm thời (mất mạng, hết giờ, 429, 5xx): giữ báo cáo trong hàng chờ để gửi lại. Lỗi còn lại là từ chối thật. */
export function isTransientFailure(e: unknown): boolean {
  const { code, status } = (e ?? {}) as { code?: string; status?: number };
  if (code && OFFLINE_CODES.has(code)) return true;
  return status === 0 || status === 429 || (typeof status === 'number' && status >= 500);
}

/** Server từ chối hẳn (gửi lại sẽ không bao giờ khác): 409 `REPORT_ID_CONFLICT` và mọi 422. Gửi lại cùng `reportId` trả 200 là đã gửi. */
export function isPermanentRejection(e: unknown): boolean {
  const { status } = (e ?? {}) as { status?: number };
  return status === 409 || status === 422;
}

/**
 * Gửi báo lỗi; thất bại tạm thời thì xếp hàng (cùng `reportId`, không nhân đôi) và trả 'queued'.
 * Server từ chối (422, 409…) thì ném lỗi cho màn báo, không xếp hàng.
 */
export async function submitOrQueue(
  userId: string,
  input: AppReportInput,
  send: (input: AppReportInput) => Promise<AppReportReceipt>,
  outbox: AppReportOutbox,
): Promise<ReportOutcome> {
  try {
    await send(input);
    return 'sent';
  } catch (e) {
    if (!isTransientFailure(e)) throw e;
    await outbox.enqueue(userId, input);
    return 'queued';
  }
}

/**
 * Ghi số phận của một báo cáo chờ sau `POST /sync/push` (UC-14): server đã ghi (kể cả gửi lại cùng `reportId`) hoặc từ chối hẳn
 * thì xoá đúng bản ghi đó (bị từ chối thì người dùng không được báo, GAP-111); lỗi tạm hoặc không có kết quả thì giữ lại.
 */
export async function applyReportFate(userId: string, reportId: string, fate: OutboxFate, outbox: AppReportOutbox): Promise<void> {
  if (fate.kind === 'done' || fate.kind === 'drop') await outbox.remove(userId, reportId);
}
