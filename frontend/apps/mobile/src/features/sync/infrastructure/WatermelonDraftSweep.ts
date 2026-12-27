import type { Database } from '@nozbe/watermelondb';

/**
 * Đợt kéo toàn bộ (trang `wipe` tới trang không còn `hasMore`) đang dở của nháp Writing, theo người học, trong
 * `database.localStorage`. Kéo toàn bộ không gửi tombstone, nên nháp đã xóa trên server chỉ nhận ra được ở trang cuối của đợt
 * (không thấy ở trang nào). Lưu lại để đợt bị ngắt (lỗi, chạm số trang tối đa, đóng app) vẫn quét được khi kéo tiếp từ cursor.
 */
export const draftSweepKey = (userId: string) => `writing.draft.sweep.${userId}`;

export interface DraftSweep {
  /** Nháp có trên máy khi đợt bắt đầu → `updatedAt` của bản server đã xác nhận lúc đó (null = chưa xác nhận). */
  start: Record<string, string | null>;
  /** Id nháp server đã gửi trong đợt. */
  seen: string[];
}

/** Không có hoặc hỏng: coi như không có đợt nào đang dở (không quét, nháp được giữ lại). */
export async function readDraftSweep(db: Database, userId: string): Promise<DraftSweep | null> {
  const raw = (await db.localStorage.get<unknown>(draftSweepKey(userId))) as Partial<DraftSweep> | null | undefined;
  if (!raw || typeof raw !== 'object' || !raw.start || typeof raw.start !== 'object' || Array.isArray(raw.start) || !Array.isArray(raw.seen)) return null;
  const start: Record<string, string | null> = {};
  for (const [id, v] of Object.entries(raw.start)) {
    if (typeof v !== 'string' && v !== null) return null;
    start[id] = v;
  }
  if (!raw.seen.every((id) => typeof id === 'string')) return null;
  return { start, seen: raw.seen };
}

/** null: đợt đã xong, bỏ trạng thái. */
export async function writeDraftSweep(db: Database, userId: string, sweep: DraftSweep | null): Promise<void> {
  if (sweep) await db.localStorage.set(draftSweepKey(userId), sweep);
  else await db.localStorage.remove(draftSweepKey(userId));
}
