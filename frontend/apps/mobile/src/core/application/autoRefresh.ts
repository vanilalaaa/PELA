/**
 * Tải lại tự động khi màn được focus hoặc app quay về từ nền. Vừa tải xong trong khoảng này thì không tải lại, để chuyển màn
 * qua lại hay bật tắt app liên tục không gọi API thừa. Làm mới chủ động (kéo để làm mới, sau thao tác ghi, nút thử lại) không
 * bị giới hạn.
 */
export const AUTO_REFRESH_MIN_INTERVAL_MS = 5000;

/** Số lần dữ liệu server vừa đổi (push đến, người dùng vừa ghi) trong lần chạy này. */
let remoteChanges = 0;

/**
 * Dữ liệu server vừa đổi: push đến (kể cả lúc app ở nền) hoặc người dùng vừa ghi ở màn khác. Mọi lần tải lại tự động kế tiếp
 * không bị giới hạn, để vào màn hay mở app từ thông báo thấy ngay dữ liệu mới.
 */
export function markDataChanged(): void {
  remoteChanges += 1;
}

/**
 * Mốc thay đổi hiện tại. Lấy lúc bắt đầu tải rồi truyền cho `markLoaded`: push đến giữa lúc đang tải thì dữ liệu vừa lấy
 * không được coi là mới.
 */
export function dataVersion(): number {
  return remoteChanges;
}

/** Nhớ lần tải thành công gần nhất theo khóa. */
export interface RefreshGate {
  /** `since`: `dataVersion()` lúc bắt đầu tải; bỏ trống là lúc gọi. */
  markLoaded(key: string, since?: number): void;
  /** true: lần tải thành công gần nhất chưa quá khoảng giới hạn. */
  isFresh(key: string): boolean;
  /** Quên một khóa, hoặc mọi khóa khi không truyền (đăng xuất). */
  forget(key?: string): void;
}

export function createRefreshGate(now: () => number = Date.now, minIntervalMs: number = AUTO_REFRESH_MIN_INTERVAL_MS): RefreshGate {
  const loadedAt = new Map<string, { at: number; changes: number }>();
  return {
    markLoaded: (key, since = remoteChanges) => void loadedAt.set(key, { at: now(), changes: since }),
    isFresh(key) {
      const loaded = loadedAt.get(key);
      return loaded !== undefined && loaded.changes === remoteChanges && now() - loaded.at < minIntervalMs;
    },
    forget(key) {
      if (key === undefined) loadedAt.clear();
      else loadedAt.delete(key);
    },
  };
}

/**
 * Màn có ảnh chụp offline: tải lại tự động khi chưa tải gần đây, hoặc khi ảnh chụp trên máy đã bị xóa. Thao tác ghi (ghim huy
 * hiệu, chặn, kết bạn…) xóa ảnh chụp để lần vào màn sau lấy dữ liệu mới, nên quay lại ngay trong khoảng giới hạn vẫn tải.
 */
export async function shouldAutoRefresh(fresh: boolean, snapshotCleared: () => Promise<boolean>): Promise<boolean> {
  if (!fresh) return true;
  try {
    return await snapshotCleared();
  } catch {
    return true;
  }
}

/**
 * Tải lại một màn không có ảnh chụp. `load` trả `false` (hoặc ném lỗi) khi tải không được: lần tự động sau không bị giới hạn.
 * Đang tải thì lần gọi mới dùng chung lần đang chạy.
 */
export interface AutoRefresh {
  /** Focus, app quay về từ nền: bỏ qua nếu vừa tải thành công trong khoảng giới hạn. */
  auto(load: () => Promise<boolean | void>): Promise<void>;
  /** Làm mới chủ động: luôn tải. */
  force(load: () => Promise<boolean | void>): Promise<void>;
}

export function createAutoRefresh(now: () => number = Date.now, minIntervalMs: number = AUTO_REFRESH_MIN_INTERVAL_MS): AutoRefresh {
  const gate = createRefreshGate(now, minIntervalMs);
  let running: Promise<void> | null = null;
  const run = (load: () => Promise<boolean | void>) => {
    if (running) return running;
    const since = remoteChanges;
    running = load()
      .then(
        (ok) => {
          if (ok !== false) gate.markLoaded('', since);
        },
        () => undefined,
      )
      .finally(() => {
        running = null;
      });
    return running;
  };
  return {
    auto: (load) => (gate.isFresh('') ? Promise.resolve() : run(load)),
    force: run,
  };
}
