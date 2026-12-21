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
 * Gửi lại mọi báo cáo chờ; trả số báo cáo đã gửi. Lỗi tạm thời giữ lại. 409/422 là bị từ chối: bỏ khỏi hàng chờ để không gửi
 * mãi (người dùng không được báo, GAP-111). Lỗi khác (401, 403, 404…) cũng giữ lại, vì không phải lỗi của riêng báo cáo.
 * Mỗi báo cáo xong thì xoá đúng bản ghi đó, không ghi đè cả hàng chờ.
 */
export async function flushReports(userId: string, send: (input: AppReportInput) => Promise<AppReportReceipt>, outbox: AppReportOutbox): Promise<number> {
  let done = 0;
  for (const item of await outbox.pending(userId)) {
    try {
      await send(item);
      done += 1;
    } catch (e) {
      if (!isPermanentRejection(e)) continue;
    }
    await outbox.remove(userId, item.reportId);
  }
  return done;
}
