import { SyncUserChangedError } from './syncPush';
import { SYNC_TABLES, type SyncConfig, type SyncPullPage, type SyncPullSource, type SyncTableName } from './syncPullTypes';

/**
 * Kéo thay đổi từ server về máy (UC-14, Offline.Prefetch.Download, ADR 0014).
 *
 * - Mỗi trang ghi trong một batch WatermelonDB (áp dụng hoặc không gì cả), rồi mới lưu cursor. Mất điện giữa hai bước thì
 *   lần sau kéo lại từ cursor cũ: server trả lại các bản ghi đó, áp dụng lại không đổi kết quả (hợp đồng pull).
 * - `reset` hoặc máy đang giữ dữ liệu của tài khoản khác (hay chưa từng kéo): xóa các bảng đồng bộ rồi áp trang đầu,
 *   không đụng outbox. Bảng nội dung (Topic, Lesson, từ vựng) không có cột user_id nên máy chỉ giữ dữ liệu của một người.
 * - Dòng còn chờ trong outbox (`protectedIds`) không bị ghi đè hay xóa.
 * - Token lấy theo người đang đăng nhập lúc gọi: đổi tài khoản giữa hai trang thì dừng (`SyncUserChangedError`), không ghi
 *   dữ liệu của người sau dưới tên người trước (SEC-4).
 */

/** Bảng áp dụng: đủ 11 bảng. Nháp Writing theo luật riêng (`decideDraftPull`, draftSync.ts). */
export const APPLIED_TABLES: readonly SyncTableName[] = SYNC_TABLES;

/** Không có trang nào thì dừng sau bấy nhiêu trang; lần đồng bộ sau kéo tiếp từ cursor đã lưu. */
export const MAX_PULL_PAGES = 50;

export interface SyncPullState {
  userId: string;
  cursor: string;
  /** Bản `config` gần nhất server gửi (K37); null khi chưa từng nhận. */
  config: SyncConfig | null;
}

export type ProtectedIds = Partial<Record<SyncTableName, ReadonlySet<string>>>;

export interface ApplyPageInput {
  userId: string;
  page: SyncPullPage;
  /** Xóa các bảng trong `tables` trước khi áp (trừ dòng được bảo vệ). */
  wipe: boolean;
  tables: readonly SyncTableName[];
  protectedIds: ProtectedIds;
  /** Trạng thái lưu sau khi batch ghi xong. */
  next: SyncPullState;
  /**
   * Có từ trang `wipe` tới hết đợt kéo đó. Nháp Writing không xóa ngay khi wipe (nháp ở trang sau sẽ mất trạng thái trên máy
   * như `quota_held`, `submissionId`): ghi id đã thấy vào `seenDrafts`, tới trang cuối (`final`) mới xóa nháp không thấy.
   */
  sweep?: { seenDrafts: Set<string>; final: boolean };
}

export interface SyncLocalStore {
  readState(): Promise<SyncPullState | null>;
  applyPage(input: ApplyPageInput): Promise<void>;
}

export interface SyncPullDeps {
  source: SyncPullSource;
  store: SyncLocalStore;
  protectedIds?: (userId: string) => Promise<ProtectedIds>;
  /** Người học `userId` còn là người đang đăng nhập; vắng thì không kiểm. */
  isCurrentUser?: (userId: string) => boolean;
}

export interface SyncPullOutcome {
  pages: number;
  /** Tổng bản ghi đã áp (updated + created + deleted) ở các bảng đã áp. */
  records: number;
  wiped: boolean;
  /** Còn trang chưa kéo vì chạm `MAX_PULL_PAGES`. */
  hasMore: boolean;
}

const countRecords = (page: SyncPullPage, tables: readonly SyncTableName[]) =>
  tables.reduce((n, t) => n + page.changes[t].created.length + page.changes[t].updated.length + page.changes[t].deleted.length, 0);

export async function pullChanges(deps: SyncPullDeps, userId: string, maxPages = MAX_PULL_PAGES): Promise<SyncPullOutcome> {
  const saved = await deps.store.readState();
  const own = saved?.userId === userId ? saved : null;
  let cursor = own?.cursor ?? null;
  let config = own?.config ?? null;
  let wipeFirst = own === null;
  let sweep: ApplyPageInput['sweep'];
  const ensureUser = () => {
    if (deps.isCurrentUser && !deps.isCurrentUser(userId)) throw new SyncUserChangedError();
  };
  const outcome: SyncPullOutcome = { pages: 0, records: 0, wiped: false, hasMore: false };
  while (outcome.pages < maxPages) {
    ensureUser();
    const page = await deps.source.pull(cursor);
    const wipe = wipeFirst || page.reset;
    config = page.config ?? config;
    const protectedIds = (await deps.protectedIds?.(userId)) ?? {};
    // Dừng giữa đợt (chạm `maxPages`, lỗi) thì không quét: nháp không thấy được giữ lại, không xóa nhầm.
    if (wipe) sweep = { seenDrafts: new Set(), final: false };
    if (sweep) sweep.final = !page.hasMore;
    ensureUser();
    await deps.store.applyPage({ userId, page, wipe, tables: APPLIED_TABLES, protectedIds, next: { userId, cursor: page.cursor, config }, sweep });
    wipeFirst = false;
    cursor = page.cursor;
    outcome.pages += 1;
    outcome.records += countRecords(page, APPLIED_TABLES);
    outcome.wiped ||= wipe;
    outcome.hasMore = page.hasMore;
    if (!page.hasMore) break;
  }
  return outcome;
}
