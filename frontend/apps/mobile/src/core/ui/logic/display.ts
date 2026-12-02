/** Hàm thuần cho component hiển thị (không import React). */

/** Kẹp tỉ lệ tiến độ về [0, 1]; NaN coi là 0. */
export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return value === Infinity ? 1 : 0;
  return Math.min(1, Math.max(0, value));
}

/** Số trên Badge: quá `max` thì hiện "max+" (vd. 99+). Số âm coi là 0. */
export function formatBadgeCount(count: number, max = 99): string {
  const n = Math.max(0, Math.floor(count));
  return n > max ? `${max}+` : String(n);
}

/**
 * Hàm duy nhất định dạng số có dấu ngăn hàng nghìn: vi dùng dấu chấm (1.250), en dùng dấu phẩy (1,250).
 * Tự viết, không dùng Intl/toLocaleString vì Hermes trên Android không nhất quán. Số âm coi là 0.
 */
export function formatNumber(value: number, lang = 'vi'): string {
  const n = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
  const sep = lang.toLowerCase().startsWith('vi') ? '.' : ',';
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

/** Số trên StatPill (Figma: 1.250). */
export const formatStatNumber = formatNumber;

/** Chữ cái đầu cho Avatar: 1 chữ của từ cuối (tên tiếng Việt đặt tên riêng ở cuối), viết hoa. */
export function avatarInitial(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const last = words[words.length - 1];
  if (!last) return '?';
  const first = Array.from(last)[0] ?? '?';
  return first.toLocaleUpperCase('vi');
}

/** Số sao kẹp về [0, max] và làm tròn (StarRating chỉ hiển thị giá trị server trả về). */
export function clampStars(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(0, Math.round(value)));
}

/** Tên gọi trong lời chào: từ cuối của họ tên (tên tiếng Việt đặt tên riêng ở cuối). Rỗng → null. */
export function givenName(name: string | null | undefined): string | null {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return words[words.length - 1] ?? null;
}
