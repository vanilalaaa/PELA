/** Thời lượng dạng m:ss (làm tròn lên giây, tối thiểu 0:01 khi có audio). */
export function formatClock(totalSec: number | null): string {
  const s = Math.max(0, Math.ceil(totalSec !== null && Number.isFinite(totalSec) ? totalSec : 0));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** Có tiến độ để hiện "x/y đã nghe" hay không (server chưa trả thì ẩn, API-57). */
export const hasTopicProgress = (completedCount: number | null, clipCount: number): boolean =>
  completedCount !== null && clipCount > 0;

/** Tách câu điền từ quanh chỗ trống đầu tiên (`___` trở lên). Không có chỗ trống thì toàn câu nằm ở `before`. */
export function splitBlank(text: string): { before: string; after: string; hasBlank: boolean } {
  const m = /_{3,}/.exec(text);
  if (!m) return { before: text, after: '', hasBlank: false };
  return { before: text.slice(0, m.index).trimEnd(), after: text.slice(m.index + m[0].length).trimStart(), hasBlank: true };
}
