/**
 * Đồng hồ bài thi có giới hạn (Placement FLOW-10, Level-Up UC-25 E2): thời gian còn lại tính từ `deadline` của server, bù lệch giờ thiết bị
 * bằng `serverTime` lúc nhận lượt. Không phụ thuộc giờ máy có đúng hay không.
 */
export const WARNING_MS = 60_000;

// clockOffsetMs và remainingMs dùng chung với admin-web: nằm ở @pela/domain (không đổi hành vi).
export { clockOffsetMs, remainingMs } from '@pela/domain';

/** Tổng thời gian làm bài (giây) = deadline − serverTime (hiện ở 11, không ghi cứng). */
export function durationSec(deadlineIso: string, serverTimeIso: string): number {
  const d = Date.parse(deadlineIso);
  const s = Date.parse(serverTimeIso);
  return Number.isNaN(d) || Number.isNaN(s) ? 0 : Math.max(0, Math.round((d - s) / 1000));
}

/** mm:ss (làm tròn lên giây để không hiện 00:00 khi còn vài trăm ms). */
export function formatMmSs(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function isWarning(ms: number): boolean {
  return ms > 0 && ms <= WARNING_MS;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Thời gian chờ còn lại để hiển thị "còn n ngày / n giờ nữa": làm tròn lên; dưới 1 ngày tính theo giờ. */
export type WaitLeft = { unit: 'days' | 'hours'; count: number };

/** null khi đã hết thời gian chờ hoặc mốc không hợp lệ (BR-32, UC-25 E3). */
export function waitLeft(untilIso: string | null, now: number): WaitLeft | null {
  if (!untilIso) return null;
  const until = Date.parse(untilIso);
  if (Number.isNaN(until) || until <= now) return null;
  const ms = until - now;
  if (ms < DAY_MS) return { unit: 'hours', count: Math.max(1, Math.ceil(ms / HOUR_MS)) };
  return { unit: 'days', count: Math.ceil(ms / DAY_MS) };
}

/** Số giây còn lại tới mốc `atMs` (làm tròn lên, không âm): đếm theo mốc, không trừ dần, nên đúng cả khi app vào nền. */
export function secondsUntil(atMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((atMs - nowMs) / 1000));
}

/**
 * Số giây còn lại để hiện. `tickNow` là mốc của lần đếm gần nhất (state) và có thể cũ hơn `realNow` (vừa đặt `availableAt`
 * trong cùng lượt render): lấy mốc mới hơn để không hiện số lớn hơn thời gian chờ thật.
 */
export const countdownSeconds = (availableAt: number | null, tickNow: number, realNow: number): number =>
  availableAt === null ? 0 : secondsUntil(availableAt, Math.max(tickNow, realNow));

/** Phút:giây cho nút chờ gửi lại, phút không đệm số 0 để chạy được tới gần 1 tiếng: 45 → "0:45", 3599 → "59:59". */
export function formatMinSec(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
