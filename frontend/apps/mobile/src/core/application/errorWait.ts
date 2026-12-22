/** Thời gian chờ đọc từ lỗi API: 429 (thử lại sau n giây) và 423 (khóa tới một thời điểm). */
export interface ErrorWait {
  /** Số giây phải chờ; null nếu server không cho biết. */
  retryAfterSec: number | null;
  /** Thời điểm mở khóa (ISO) của 423 ACCOUNT_LOCKED; null nếu không có. */
  lockedUntil: string | null;
}

interface ErrorLike {
  status?: unknown;
  details?: unknown;
  retryAfterSec?: unknown;
}

const positive = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.ceil(v) : null);

/**
 * Đọc thời gian chờ từ body lỗi, ưu tiên hơn header `Retry-After`:
 * `details.retryAfterSeconds` (429) → `details.lockedUntil` (423, đổi ra số giây còn lại) → header (`retryAfterSec` của ApiRequestError).
 * `lockedUntil` luôn được trả lại (nếu hợp lệ) để màn hiện thời điểm mở khóa.
 */
export function readErrorWait(error: unknown, nowMs: number = Date.now()): ErrorWait {
  const err = (typeof error === 'object' && error !== null ? error : {}) as ErrorLike;
  const d = typeof err.details === 'object' && err.details !== null && !Array.isArray(err.details) ? (err.details as Record<string, unknown>) : {};
  const rawLocked = typeof d.lockedUntil === 'string' ? Date.parse(d.lockedUntil) : NaN;
  const lockedUntil = Number.isNaN(rawLocked) ? null : (d.lockedUntil as string);
  const fromBody = positive(d.retryAfterSeconds);
  const fromLock = lockedUntil === null ? null : positive((rawLocked - nowMs) / 1000);
  return { retryAfterSec: fromBody ?? fromLock ?? positive(err.retryAfterSec), lockedUntil };
}
