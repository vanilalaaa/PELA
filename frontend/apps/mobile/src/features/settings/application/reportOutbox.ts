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
    const queue = await outbox.list(userId);
    if (!queue.some((r) => r.reportId === input.reportId)) await outbox.replace(userId, [...queue, input]);
    return 'queued';
  }
}

/** Gửi lại mọi báo cáo chờ; trả số báo cáo đã xong. Lỗi tạm thời giữ lại, bị từ chối thì bỏ (không gửi lại mãi). */
export async function flushReports(userId: string, send: (input: AppReportInput) => Promise<AppReportReceipt>, outbox: AppReportOutbox): Promise<number> {
  let done = 0;
  for (const item of await outbox.list(userId)) {
    try {
      await send(item);
      done += 1;
    } catch (e) {
      if (isTransientFailure(e)) continue;
    }
    // Đã gửi hoặc bị từ chối: bỏ khỏi hàng chờ (đọc lại để không ghi đè thay đổi xen giữa).
    await outbox.replace(userId, (await outbox.list(userId)).filter((r) => r.reportId !== item.reportId));
  }
  return done;
}
