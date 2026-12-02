/**
 * Đếm lùi theo giờ server, dùng chung mobile và admin-web: bù lệch giờ thiết bị bằng thời điểm server lúc nhận
 * phản hồi (trường `serverTime` hoặc header `Date`), nên không phụ thuộc giờ máy có đúng hay không.
 */

/** Độ lệch server − thiết bị (ms) đo lúc nhận phản hồi. Giá trị sai → 0. */
export function clockOffsetMs(serverTimeIso: string, deviceNowAtReceive: number): number {
  const server = Date.parse(serverTimeIso);
  return Number.isNaN(server) ? 0 : server - deviceNowAtReceive;
}

/** Thời gian còn lại (ms, ≥ 0) tới mốc `deadlineIso` theo giờ server ước tính = giờ thiết bị + độ lệch. Mốc sai → 0. */
export function remainingMs(deadlineIso: string, offsetMs: number, deviceNow: number): number {
  const deadline = Date.parse(deadlineIso);
  if (Number.isNaN(deadline)) return 0;
  return Math.max(0, deadline - (deviceNow + offsetMs));
}
