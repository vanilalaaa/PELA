/** Tổng chuẩn server trả sau `POST /sync/push` (BR-23). */
export interface CanonicalTotals {
  starTotal: number;
  currentStreak: number;
}

/**
 * Thay số Sao và streak tạm trong dữ liệu đang hiện (Home, Hồ sơ) bằng tổng chuẩn của server. Dữ liệu không có hai trường đó,
 * hoặc đã đúng, thì trả nguyên đối tượng cũ (không vẽ lại màn).
 */
export function applyCanonical<T>(data: T, canonical: CanonicalTotals): T {
  if (!data || typeof data !== 'object') return data;
  const d = data as Record<string, unknown>;
  if (typeof d.starTotal !== 'number' || typeof d.currentStreak !== 'number') return data;
  if (d.starTotal === canonical.starTotal && d.currentStreak === canonical.currentStreak) return data;
  return { ...d, starTotal: canonical.starTotal, currentStreak: canonical.currentStreak } as T;
}
