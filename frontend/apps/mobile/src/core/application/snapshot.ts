/**
 * Ảnh chụp dữ liệu màn (Home, Roadmap) lưu trên máy theo userId: mở app hiện ảnh chụp trước rồi làm mới;
 * mất mạng thì vẫn có dữ liệu cũ. Tạm dùng `database.localStorage`; thay bằng bảng WatermelonDB khi làm
 * đồng bộ (docs/backlog.md).
 */
export interface SnapshotStore<T> {
  load(userId: string): Promise<T | null>;
  save(userId: string, value: T): Promise<void>;
  clear(): Promise<void>;
}

export type LoadError = 'offline' | 'network' | 'unknown';

export interface SnapshotState<T> {
  data: T | null;
  /** true khi `data` là ảnh chụp cũ, chưa được server xác nhận lần này. */
  stale: boolean;
  loading: boolean;
  /** Lỗi lần làm mới gần nhất; có ảnh chụp thì `offline` không báo (đã có dữ liệu cũ + banner). */
  error: LoadError | null;
}

export const INITIAL_SNAPSHOT_STATE: SnapshotState<never> = { data: null, stale: false, loading: true, error: null };

/**
 * Banner "đang dùng dữ liệu cũ" chỉ hiện khi đã tải xong mà vẫn phải dùng ảnh chụp (lỗi tải hoặc mất mạng).
 * Đang tải lại thì ảnh chụp chỉ là dữ liệu tạm, chưa phải lỗi.
 */
export const showsStaleNotice = (state: Pick<SnapshotState<unknown>, 'stale' | 'loading'>): boolean => state.stale && !state.loading;

function errorKind(e: unknown): LoadError {
  return (e as { status?: number } | null)?.status === 0 ? 'network' : 'unknown';
}

export interface RefreshInput<T> {
  userId: string | null;
  store: SnapshotStore<T>;
  fetch: () => Promise<T>;
  online: boolean;
  /** Gọi mỗi khi trạng thái đổi (ảnh chụp đọc xong, kết quả làm mới). */
  emit: (state: SnapshotState<T>) => void;
  /** Dữ liệu đang hiển thị (lần làm mới sau): giữ khi chưa có gì mới. */
  current?: T | null;
}

/**
 * Đọc ảnh chụp rồi làm mới từ repository. Thành công thì lưu ảnh chụp mới. Lỗi ghi/đọc ảnh chụp không
 * làm hỏng màn (bỏ qua).
 */
export async function refreshWithSnapshot<T>({ userId, store, fetch, online, emit, current = null }: RefreshInput<T>): Promise<void> {
  let cached: T | null = current;
  if (cached === null && userId) {
    cached = await store.load(userId).catch(() => null);
  }
  emit({ data: cached, stale: cached !== null, loading: online, error: null });
  if (!online) {
    emit({ data: cached, stale: cached !== null, loading: false, error: cached ? null : 'offline' });
    return;
  }
  try {
    const fresh = await fetch();
    if (userId) await store.save(userId, fresh).catch(() => undefined);
    emit({ data: fresh, stale: false, loading: false, error: null });
  } catch (e) {
    emit({ data: cached, stale: cached !== null, loading: false, error: errorKind(e) });
  }
}

/** Ảnh chụp kèm userId, dạng lưu trong kho. Dữ liệu cũ/hỏng hoặc của người khác → null. */
export function readOwnSnapshot<T>(stored: unknown, userId: string, parse: (raw: unknown) => T | null): T | null {
  if (!stored || typeof stored !== 'object') return null;
  const s = stored as { userId?: unknown; value?: unknown };
  return s.userId === userId ? parse(s.value) : null;
}
